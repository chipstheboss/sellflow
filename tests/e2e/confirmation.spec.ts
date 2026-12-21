import { createHash, randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";

const encoded = process.env.SELLFLOW_CONFIRMATION_TEST_FIXTURES;
const fixture = encoded ? JSON.parse(encoded) as { run: string; companyId: string; sessions: Record<string, string> } : null;

const withSms = process.env.SELLFLOW_V2_MODE === "simulated";

test("email delivers private two-step confirmation links with optional simulated SMS", async ({ browser, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable confirmation fixtures.");
  if (!fixture || !baseURL) return;
  test.setTimeout(60000);
  const origin = new URL(baseURL).origin;
  const cookie = new URL(baseURL).protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const auth = (role: string) => ({ Origin: origin, Cookie: `${cookie}=${fixture.sessions[role]}` });
  const publicApi = "/api/public/confirmation";
  const client = (token: string, action: string, details: object = {}) =>
    request.post(publicApi, { headers: { Origin: origin }, data: { token, action, ...details } });
  const storeId = `${fixture.run}-store`;
  const root = `/api/companies/${fixture.companyId}`;
  const mailbox = process.env.SELLFLOW_MAILPIT_URL ?? "http://localhost:8025";
  const tokenIn = (text: string) => text.match(/\/confirmation#([A-Za-z0-9_-]{43})/)?.[1];

  const store = await request.patch(`${root}/stores/${storeId}`, {
    headers: auth("merchant"),
    data: {
      name: "Boutique recette confirmation", city: "Rabat", address: "Adresse boutique",
      contactEmail: "contact@example.test", contactPhone: "+212600123000", confirmationChannels: withSms ? ["EMAIL", "SMS"] : ["EMAIL"],
      senderName: "Boutique Test",
    },
  });
  expect(store.status()).toBe(200);

  async function createOrder(suffix: string) {
    const email = `${suffix}@${fixture!.run}.example.test`;
    const creation = await request.post(`${root}/orders`, {
      headers: auth("merchant"), data: {
        storeId, name: "Salma Privée", email, phone: "+212600123456", address: "12 rue Privée",
        city: "Rabat", codAmount: "249", externalReference: suffix,
        items: [{ label: "Coffret recette", quantity: 2, unitPrice: "124.50" }],
      },
    });
    expect(creation.status()).toBe(200);
    const { id, reference } = await creation.json() as { id: string; reference: string };
    return { id, email, reference, api: `${root}/orders/${id}`, confirmation: `${root}/orders/${id}/confirmation` };
  }

  async function links(order: Awaited<ReturnType<typeof createOrder>>) {
    type Message = { id: string; channel: string; status: string; recipientMasked: string };
    type Journal = { job: { status: string }; messages: Message[] };
    let snapshot: Journal | undefined;
    await expect.poll(async () => {
      const response = await request.get(order.confirmation, { headers: auth("merchant") });
      snapshot = await response.json() as Journal;
      return snapshot.job?.status;
    }, { timeout: 15000 }).toBe("COMPLETED");
    const messages = snapshot!.messages;
    expect(messages.map((item) => item.status)).toEqual(withSms ? ["SENT", "SENT"] : ["SENT"]);
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain(order.email);
    expect(serialized).not.toContain("+212600123456");
    expect(serialized).not.toContain("/confirmation#");

    let smsToken: string | undefined;
    if (withSms) {
      const smsMessage = messages.find((item) => item.channel === "SMS")!;
      const smsApi = `${order.confirmation}/sms/${smsMessage.id}`;
      expect((await request.get(smsApi, { headers: auth("other") })).status()).toBe(404);
      expect((await request.get(smsApi, { headers: auth("agent") })).status()).toBe(404);
      const sms = await request.get(smsApi, { headers: auth("merchant") });
      expect(sms.status()).toBe(200);
      const text = (await sms.json()).text as string;
      smsToken = tokenIn(text) ?? undefined;
      expect(smsToken).toBeTruthy();
    }
    const query = await request.get(`${mailbox}/api/v1/search?query=${encodeURIComponent("to:" + order.email)}`);
    const { messages: received } = await query.json() as { messages: { ID: string }[] };
    expect(received).toHaveLength(1);
    const mail = await request.get(`${mailbox}/api/v1/message/${received[0].ID}`);
    const emailToken = tokenIn((await mail.json()).Text);
    expect(emailToken).toBeTruthy();
    expect(emailToken).not.toBe(smsToken);
    return { alternate: smsToken ?? emailToken!, email: emailToken! };
  }

  async function orderState(order: Awaited<ReturnType<typeof createOrder>>) {
    return (await (await request.get(order.api, { headers: auth("merchant") })).json()).order;
  }

  const first = await createOrder("email-confirm");
  const second = await createOrder("sms-cancel");
  expect((await request.post(first.confirmation, { headers: auth("agent"), data: {} })).status()).toBe(404);
  const merchantSession = await browser.newContext();
  await merchantSession.addCookies([{ name: cookie, value: fixture.sessions.merchant, url: origin }]);
  const merchantPage = await merchantSession.newPage();
  await merchantPage.goto(origin + `/espace/${fixture.companyId}/commandes/${first.id}`);
  await merchantPage.getByRole("button", { name: "Envoyer le lien de confirmation" }).click();
  const accepted = await Promise.all([1, 2].map(() => request.post(first.confirmation, { headers: auth("merchant"), data: {} })));
  expect(accepted.every((response) => response.ok())).toBe(true);
  const acceptedJobs = await Promise.all(accepted.map((response) => response.json()));
  expect(acceptedJobs[0].id).toBe(acceptedJobs[1].id);
  expect((await request.post(second.confirmation, { headers: auth("merchant"), data: {} })).ok()).toBe(true);
  const firstLinks = await links(first);
  const secondLinks = await links(second);
  if (withSms) {
    await merchantPage.getByRole("button", { name: "Voir le SMS simulé" }).click();
    await expect(merchantPage.getByText(new RegExp(firstLinks.alternate))).toBeVisible();
  }
  await merchantSession.close();
  expect((await request.get("/confirmation")).ok()).toBe(true);
  expect((await request.get(publicApi)).status()).toBe(405);
  expect((await orderState(first)).confirmationStatus).toBe("PENDING");
  expect((await client(firstLinks.email, "commit", { decision: "CONFIRMED" })).status()).toBe(400);
  const opposingProof = await (await client(firstLinks.alternate, "choose", { decision: "CANCELLED" })).json();
  expect((await request.post(publicApi, {
    headers: { Origin: "https://external.example.test" }, data: { token: firstLinks.email, action: "preview" },
  })).status()).toBe(403);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    await page.goto(origin + "/confirmation#" + firstLinks.email);
    await expect(page.getByRole("heading", { name: "Vérifiez votre commande" })).toBeVisible();
    await expect(page.getByText("Coffret recette")).toBeVisible();
    await expect(page.getByText("249.00 MAD")).toBeVisible();
    await expect(page.getByText("12 rue Privée")).toHaveCount(0);
    await expect(page.getByText("Salma Privée")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: "Confirmer", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Valider la confirmation" })).toBeVisible();
    expect((await orderState(first)).confirmationStatus).toBe("PENDING");
    await page.getByRole("button", { name: "Valider ma décision" }).dblclick();
    await expect(page.getByRole("heading", { name: "Commande confirmée" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Commande confirmée" })).toBeVisible();
    await expect(page.getByText(first.reference)).toHaveCount(0);
    expect(await (await client(firstLinks.alternate, "preview")).json()).toEqual({ kind: "result", decision: "CONFIRMED" });
    expect(await (await client(firstLinks.alternate, "commit", { decision: "CANCELLED", proof: opposingProof.proof })).json())
      .toEqual({ kind: "result", decision: "CONFIRMED" });

    await page.goto(origin + "/confirmation#" + secondLinks.alternate);
    await expect(page.getByRole("heading", { name: "Vérifiez votre commande" })).toBeVisible();
    await page.getByRole("button", { name: "Annuler", exact: true }).click();
    expect((await orderState(second)).confirmationStatus).toBe("PENDING");
    await page.getByRole("button", { name: "Valider ma décision" }).click();
    await expect(page.getByRole("heading", { name: "Commande annulée" })).toBeVisible();
    expect(await (await client(secondLinks.email, "preview")).json()).toEqual({ kind: "result", decision: "CANCELLED" });
  } finally {
    await context.close();
  }

  for (const order of [first, second]) {
    const state = await orderState(order);
    expect(state.history.filter((event: { origin: string }) => event.origin === "CUSTOMER")).toHaveLength(1);
    expect(state.deliveryStatus).toBe("NOT_SHIPPED");
    expect(state.codStatus).toBe("NOT_COLLECTED");
  }
  const expired = createHash("sha256").update(fixture.run + ":expired").digest("base64url");
  const expiredResult = await client(expired, "preview");
  expect(expiredResult.status()).toBe(404);
  expect(Object.keys(await expiredResult.json())).toEqual(["error"]);

  const fake = randomBytes(32).toString("base64url");
  const recent = await Promise.all(Array.from({ length: 30 }, () => client(fake, "preview")));
  expect(recent.some((result) => result.status() === 429 && result.headers()["retry-after"] === "60")).toBe(true);
});
