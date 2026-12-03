import { expect, test } from "@playwright/test";

const encoded = process.env.SELLFLOW_FINANCE_TEST_FIXTURES;
const fixture = encoded ? JSON.parse(encoded) as {
  run: string; companyId: string; sessions: Record<string, string>;
} : null;

test("records 249 MAD, pays 100 then 149, and guards concurrent and unauthorized operations", async ({ browser, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable finance fixtures.");
  if (!fixture || !baseURL) return;
  test.setTimeout(60000);
  const { companyId, run, sessions } = fixture;
  const origin = new URL(baseURL).origin;
  const cookie = new URL(baseURL).protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const auth = (role = "merchant") => ({ Origin: origin, Cookie: `${cookie}=${sessions[role]}` });
  const root = `/api/companies/${companyId}`;
  const finance = `${root}/finance`;
  const workspace = `/espace/${companyId}/finances`;
  const storeId = `${run}-store`;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", dateStyle: "short" }).format(new Date());

  const carrier = await request.post(`${root}/stores/${storeId}/carriers`, { headers: auth(), data: { name: "Transport financier" } });
  expect(carrier.ok()).toBeTruthy();
  const carrierId = (await carrier.json()).id;
  async function create(suffix: string) {
    const response = await request.post(`${root}/orders`, { headers: auth(), data: {
      storeId, name: "Cliente financière fictive", phone: "+212600123456", city: "Rabat", address: "12 rue de la Recette",
      codAmount: "249.00", externalReference: `FIN-${suffix}`, items: [{ label: "Article", quantity: 1, unitPrice: "249.00" }],
    } });
    expect(response.ok()).toBe(true);
    return response.json() as Promise<{ id: string; reference: string }>;
  }
  async function deliver(id: string) {
    const order = `${root}/orders/${id}`;
    expect((await request.post(`${order}/decision`, { headers: auth(), data: { status: "CONFIRMED", note: "Client joint." } })).ok()).toBe(true);
    expect((await request.post(`${order}/shipment`, { headers: auth(), data: { carrierId, trackingNumber: `TR-${id}`, shippedOn: today } })).ok()).toBe(true);
    expect((await request.patch(`${order}/shipment`, { headers: auth(), data: { status: "DELIVERED", expectedStatus: "SHIPPED" } })).ok()).toBe(true);
  }
  const collect = (id: string, amount = "249.00", role = "merchant") => request.post(`${finance}/${id}/collection`, {
    headers: auth(role), data: { amount, collectedOn: today },
  });
  const payout = (id: string, amount: string, reference: string, role = "merchant") => request.post(`${finance}/${id}/payouts`, {
    headers: auth(role), data: { amount, reference, paidOn: today },
  });
  const first = await create("MAIN");
  const second = await create("RACE");
  expect((await request.get(finance)).status()).toBe(401);
  for (const role of ["agent", "other", "admin"]) {
    const denied = role === "admin" ? 403 : 404;
    expect((await request.get(finance, { headers: auth(role) })).status()).toBe(denied);
    expect((await request.get(`${finance}/export`, { headers: auth(role) })).status()).toBe(denied);
    expect((await request.get(`${finance}/${first.id}`, { headers: auth(role) })).status()).toBe(denied);
    expect((await collect(first.id, "249.00", role)).status()).toBe(denied);
    expect((await payout(first.id, "1", "UNAUTHORIZED", role)).status()).toBe(denied);
  }
  expect((await collect(first.id)).status()).toBe(409);
  expect((await payout(first.id, "10", "EARLY")).status()).toBe(409);
  await deliver(first.id);
  await deliver(second.id);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.addCookies([{ name: cookie, value: sessions.merchant, url: origin }]);
    const page = await context.newPage();
    await page.goto(`${origin}${workspace}/${first.id}`);
    await expect(page.getByRole("heading", { name: "Non encaissé" })).toBeVisible();
    await expect(page.getByLabel("Montant (MAD)")).toHaveValue("249.00");
    await page.getByRole("button", { name: "Enregistrer l’encaissement" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirmer", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Encaissé", exact: true })).toBeVisible();
    expect((await collect(first.id)).status()).toBe(409);
    for (const amount of ["0", "-1", "0.001"]) expect((await payout(first.id, amount, "INVALIDE")).status()).toBe(400);
    expect((await payout(first.id, "249.01", "TROP")).status()).toBe(409);

    await page.getByLabel("Montant (MAD)").fill("100,00");
    await page.getByLabel("Référence du reversement").fill("REV-100");
    await page.getByRole("button", { name: "Enregistrer le reversement" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirmer", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Partiellement reversé" })).toBeVisible();
    await expect(page.getByLabel("Montant (MAD)")).toHaveValue("149.00");
    const partial = await (await request.get(`${finance}/${first.id}`, { headers: auth() })).json();
    expect(partial).toMatchObject({ expected: "249.00", collected: "249.00", paidOut: "100.00", remaining: "149.00",
      status: "PARTIALLY_PAID_OUT", payouts: [{ reference: "REV-100", amount: "100.00" }] });
    expect((await payout(first.id, "100", "REV-100")).status()).toBe(409);

    const final = await payout(first.id, "149", "REV-149");
    expect(final.status()).toBe(200);
    expect(await final.json()).toMatchObject({ status: "PAID_OUT", paidOut: "249.00", remaining: "0.00" });
    expect((await payout(first.id, "0.01", "TROP-2")).status()).toBe(409);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Totalement reversé" })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "REV-100" })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "REV-149" })).toBeVisible();

    const collections = await Promise.all([collect(second.id, "50"), collect(second.id, "50")]);
    expect(collections.map((response) => response.status()).sort()).toEqual([200, 409]);
    const duplicate = await payout(second.id, "1", "REV-100");
    expect(duplicate.status()).toBe(409);
    expect((await duplicate.json()).error).toContain("déjà utilisée dans l’entreprise");
    const payments = await Promise.all([payout(second.id, "40", "RACE-A"), payout(second.id, "40", "RACE-B")]);
    expect(payments.map((response) => response.status()).sort()).toEqual([200, 409]);
    const raced = await (await request.get(`${finance}/${second.id}`, { headers: auth() })).json();
    expect(raced).toMatchObject({ expected: "249.00", collected: "50.00", paidOut: "40.00", remaining: "10.00" });
    expect(raced.payouts).toHaveLength(1);

    const filters = new URLSearchParams({ store: storeId, status: "PAID_OUT", from: today, to: today });
    const list = await (await request.get(`${finance}?${filters}`, { headers: auth() })).json();
    expect(list).toMatchObject({ total: 1, totals: { expected: "249.00", collected: "249.00", paidOut: "249.00", remaining: "0.00" } });
    const csv = await request.get(`${finance}/export?${filters}`, { headers: auth() });
    expect(csv.headers()["content-disposition"]).toContain("sellflow-finances.csv");
    const csvText = await csv.text();
    expect(csvText).toContain(first.reference);
    expect(csvText).not.toContain(second.reference);

    await page.goto(`${origin}${workspace}?${filters}`);
    await expect(page.getByRole("table").getByRole("link", { name: first.reference })).toBeVisible();
    await expect(page.getByRole("link", { name: second.reference })).toHaveCount(0);
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Exporter le CSV" }).click();
    expect((await download).suggestedFilename()).toBe("sellflow-finances.csv");

    expect((await request.post(`${root}/orders/assignment`, { headers: auth(),
      data: { orderIds: [first.id], membershipId: `${run}-m-agent` },
    })).ok()).toBe(true);
    const agentOrder = await request.get(`${root}/orders/${first.id}`, { headers: auth("agent") });
    expect(agentOrder.ok()).toBe(true);
    expect(await agentOrder.text()).not.toMatch(/"codStatus"|COLLECTION_RECORDED|PAYOUT_RECORDED|REV-149/);
  } finally { await context.close(); }
});
