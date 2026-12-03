import { createHmac } from "node:crypto";
import { expect, test, type APIRequestContext, type Browser } from "@playwright/test";

const fixtureJson = process.env.SELLFLOW_V2_TEST_FIXTURES;
const fixture = fixtureJson ? JSON.parse(fixtureJson) as { run: string; companyId: string; sessions: Record<string, string> } : null;

function setup(request: APIRequestContext, url: string) {
  const data = fixture!;
  const root = "/api/companies/" + data.companyId;
  const workspace = "/espace/" + data.companyId;
  const storeId = data.run + "-store";
  const store = root + "/stores/" + storeId;
  const origin = new URL(url).origin;
  const name = new URL(url).protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const auth = (role = "merchant") => ({ Origin: origin, Cookie: name + "=" + data.sessions[role] });
  const get = async (path: string) => {
    const response = await request.get(path, { headers: auth() });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  async function merchantPage(browser: Browser) {
    const context = await browser.newContext();
    await context.addCookies([{ name, value: data.sessions.merchant, url: origin }]);
    return { context, page: await context.newPage() };
  }
  async function createOrder(reference: string) {
    const response = await request.post(root + "/orders", {
      headers: auth(), data: {
        storeId, name: "Cliente fictive", phone: "+212600123456", email: "v2-test@example.test", address: "12 rue Démo", city: "Rabat",
        externalReference: reference, codAmount: "249.00", items: [{ label: "Article", quantity: 2, unitPrice: "124.50" }],
      },
    });
    expect(response.ok()).toBe(true);
    return (await response.json()).id as string;
  }
  return { root, store, storeId, workspace, origin, auth, get, merchantPage, createOrder };
}

test("Shopify simulated import is durable, deduplicated and isolated", async ({ request, browser, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires an isolated simulated V2 stack.");
  const env = setup(request, baseURL!);
  const { context, page } = await env.merchantPage(browser);
  await page.goto(env.origin + env.workspace + "/boutiques/" + env.storeId);
  await expect(page.getByText("Mode simulé · données fictives")).toBeVisible();
  await page.getByLabel("Identifiant de commande fictive").fill("249177");
  await page.getByRole("button", { name: "Simuler un événement Shopify" }).click();
  await expect(page.getByText("Importée", { exact: true })).toBeVisible({ timeout: 20000 });
  const body = { externalId: "249177" };
  const denied = await request.post(env.store + "/integrations", { headers: env.auth("other"), data: body });
  expect(denied.status()).toBe(404);
  const repeated = await request.post(env.store + "/integrations", { headers: env.auth(), data: body });
  expect(await repeated.json()).toEqual({ queued: false });
  const list = await env.get(env.root + "/orders?q=SHOPIFY-249177");
  expect(list.total).toBe(1);
  const details = await env.get(env.root + "/orders/" + list.orders[0].id);
  expect(details.order).toMatchObject({ codAmount: "249", source: "SHOPIFY", items: [{ quantity: 2, unitPrice: "124.5" }] });
  await context.close();
});

test("configured live webhook routes authenticate raw bodies and acknowledge replayed deliveries", async ({ request }) => {
  test.skip(process.env.SELLFLOW_V2_LIVE_WEBHOOK_TEST !== "1", "Requires an isolated stack configured for fake live webhooks.");
  const shopBody = JSON.stringify({ admin_graphql_api_id: "gid://shopify/Order/77249" });
  const sendShopify = (signature: string, domain = "sellflow-webhook-test.myshopify.com") => request.post("/api/integrations/shopify", {
    data: shopBody,
    headers: { "Content-Type": "application/json", "X-Shopify-Shop-Domain": domain, "X-Shopify-Topic": "orders/create",
      "X-Shopify-Event-Id": "test-shopify-v2", "X-Shopify-Hmac-Sha256": signature },
  });
  const shopSignature = createHmac("sha256", "fixture-shopify-secret").update(shopBody).digest("base64");
  expect((await sendShopify("invalid")).status()).toBe(401);
  expect((await sendShopify(shopSignature, "other-store.myshopify.com")).status()).toBe(403);
  expect((await sendShopify(shopSignature)).status()).toBe(204);
  expect((await sendShopify(shopSignature)).status()).toBe(204);

  const callback = "/api/integrations/whatsapp?hub.mode=subscribe&hub.challenge=987654&hub.verify_token=";
  expect((await request.get(callback + "invalid")).status()).toBe(403);
  expect(await (await request.get(callback + "fixture-verify")).text()).toBe("987654");
  const signedPost = (provider: string, header: string, secret: string, value: unknown) => {
    const body = JSON.stringify(value);
    const signature = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
    return request.post("/api/integrations/" + provider, {
      data: body, headers: { "Content-Type": "application/json", [header]: signature },
    });
  };
  const whatsapp = { entry: [{ changes: [{ field: "messages", value: {
    metadata: { phone_number_id: "123456789" },
    statuses: [{ id: "wamid.test-v2", status: "delivered", timestamp: String(Math.floor(Date.now() / 1000)) }],
  } }] }] };
  expect((await signedPost("whatsapp", "X-Hub-Signature-256", "invalid", whatsapp)).status()).toBe(401);
  for (let delivery = 0; delivery < 2; delivery++) {
    expect((await signedPost("whatsapp", "X-Hub-Signature-256", "fixture-whatsapp-secret", whatsapp)).status()).toBe(204);
  }
  const carrier = { eventId: "carrier-pending-249", clientReference: "SF-CARRIER-00000000000040008000000000000249",
    status: "IN_TRANSIT", observedAt: new Date().toISOString() };
  expect((await signedPost("carrier", "X-SellFlow-Signature", "invalid", carrier)).status()).toBe(401);
  for (let delivery = 0; delivery < 2; delivery++) {
    expect((await signedPost("carrier", "X-SellFlow-Signature", "fixture-carrier-secret", carrier)).status()).toBe(204);
  }
});

test("WhatsApp simulated delivery uses the private preview and two-step client confirmation", async ({ request, browser, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires an isolated simulated V2 stack.");
  const env = setup(request, baseURL!);
  const { context, page } = await env.merchantPage(browser);
  await page.goto(env.origin + env.workspace + "/boutiques/" + env.storeId);
  await page.getByLabel("WhatsApp", { exact: true }).check();
  await page.getByLabel("E-mail", { exact: true }).uncheck();
  await page.getByRole("button", { name: "Enregistrer la boutique" }).click();
  await expect(page.getByText("Boutique enregistrée.")).toBeVisible();
  const id = await env.createOrder("WA-V2-DEMO");
  const endpoint = env.root + "/orders/" + id;
  await page.goto(env.origin + env.workspace + "/commandes/" + id);
  await page.getByRole("button", { name: "Envoyer le lien de confirmation" }).click();
  await expect.poll(async () => (await env.get(endpoint + "/confirmation")).messages[0]?.providerStatus,
    { timeout: 20000 }).toBe("delivered");
  const journal = await env.get(endpoint + "/confirmation");
  expect(journal.messages).toEqual([expect.objectContaining({ channel: "WHATSAPP", status: "SENT", recipientMasked: "••••56" })]);
  expect(JSON.stringify(journal)).not.toContain("/confirmation#");
  const preview = endpoint + "/confirmation/sms/" + journal.messages[0].id;
  expect((await request.get(preview, { headers: env.auth("agent") })).status()).toBe(404);
  await page.reload();
  await page.getByRole("button", { name: "Voir le WhatsApp simulé" }).click();
  const previewText = await page.locator(".simulation-preview").innerText();
  const link = previewText.match(/https?:\/\/\S+\/confirmation#[A-Za-z0-9_-]{43}/)?.[0];
  expect(link).toBeTruthy();
  const client = await browser.newPage();
  await client.goto(link!);
  await client.getByRole("button", { name: "Confirmer", exact: true }).click();
  await client.getByRole("button", { name: "Valider ma décision" }).click();
  await expect(client.getByRole("heading", { name: "Commande confirmée" })).toBeVisible();
  expect((await env.get(endpoint)).order.confirmationStatus).toBe("CONFIRMED");
  await client.close();
  await context.close();
});

test("Carrier simulation creates a single parcel and protects the final delivery state", async ({ request, browser, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires an isolated simulated V2 stack.");
  const env = setup(request, baseURL!);
  const carrier = await request.post(env.store + "/carriers", { headers: env.auth(), data: { name: "Transporteur V2" } });
  expect(carrier.ok()).toBe(true);
  const { id: carrierId } = await carrier.json();
  const id = await env.createOrder("SHIP-V2-DEMO");
  const endpoint = env.root + "/orders/" + id;
  const status = async () => (await env.get(endpoint)).order.deliveryStatus;
  const decide = await request.post(endpoint + "/decision", { headers: env.auth(), data: { status: "CONFIRMED", note: "Vérifié par téléphone." } });
  expect(decide.ok()).toBe(true);
  const { context, page } = await env.merchantPage(browser);
  await page.goto(env.origin + env.workspace + "/commandes/" + id);
  await page.getByLabel("Transporteur de simulation").selectOption(carrierId);
  await page.getByRole("button", { name: "Créer un colis simulé" }).click();
  const repeat = await request.post(endpoint + "/shipment", { headers: env.auth(), data: { integrated: true, carrierId } });
  expect([200, 409]).toContain(repeat.status());
  await expect(page.getByText(/Transporteur V2 · Suivi SIM-/)).toBeVisible({ timeout: 20000 });
  await expect.poll(status).toBe("SHIPPED");
  const follow = async (state: string) => {
    await page.getByLabel("Événement de suivi simulé").selectOption(state);
    await page.getByRole("button", { name: "Simuler le suivi" }).click();
  };
  await follow("IN_TRANSIT");
  await expect.poll(status, { timeout: 15000 }).toBe("IN_TRANSIT");
  await follow("DELIVERED");
  await expect.poll(status, { timeout: 15000 }).toBe("DELIVERED");
  await follow("FAILED");
  await expect(page.getByText("Événement de suivi ignoré. Le statut actuel est conservé.")).toBeVisible({ timeout: 20000 });
  const sync = await env.get(endpoint);
  expect(sync.order.history.filter((row: { nextDelivery: string }) => row.nextDelivery === "SHIPPED")).toHaveLength(1);
  await expect.poll(async () => {
    const detail = await env.get(endpoint);
    return detail.order.deliveryStatus;
  }).toBe("DELIVERED");
  await context.close();
});
