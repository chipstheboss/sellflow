import { expect, test } from "@playwright/test";

const encoded = process.env.SELLFLOW_SHIPPING_TEST_FIXTURES;
const fixture = encoded ? JSON.parse(encoded) as {
  run: string; companyId: string; orderId: string; sessions: Record<string, string>;
} : null;

test("prepares and tracks exactly one parcel with audited status changes", async ({ browser, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable shipment fixtures.");
  if (!fixture || !baseURL) return;
  test.setTimeout(60000);
  const origin = new URL(baseURL).origin;
  const cookie = new URL(baseURL).protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const auth = (role = "merchant") => ({ Origin: origin, Cookie: `${cookie}=${fixture.sessions[role]}` });
  const api = `/api/companies/${fixture.companyId}`;
  const workspace = `/espace/${fixture.companyId}`;
  const storeId = `${fixture.run}-store`;
  const carrierResponse = await request.post(`${api}/stores/${storeId}/carriers`, { headers: auth(), data: {
    name: "Transporteur recette", websiteUrl: "https://carrier.example.test",
    trackingUrlTemplate: "https://carrier.example.test/colis?id={trackingNumber}",
  } });
  expect(carrierResponse.ok()).toBeTruthy();
  const { id: carrierId } = await carrierResponse.json();
  const create = async (suffix: string) => {
    const response = await request.post(`${api}/orders`, { headers: auth(), data: {
      storeId, name: "Salma Recette", phone: "+212600123456", city: "Rabat", address: 'Rue "Atlas"; entrée 2',
      externalReference: `LIV-${suffix}`, codAmount: "125.75",
      items: [{ label: "Tasse", quantity: 1, unitPrice: "125.75" }],
    } });
    expect(response.ok()).toBeTruthy();
    return response.json() as Promise<{ id: string; reference: string }>;
  };
  const confirm = async (id: string) => expect((await request.post(`${api}/orders/${id}/decision`, {
    headers: auth(), data: { status: "CONFIRMED", note: "Appel de vérification." },
  })).ok()).toBeTruthy();
  const ship = (id: string, role = "merchant", overrides = {}) => request.post(`${api}/orders/${id}/shipment`, {
    headers: auth(role), data: { carrierId, trackingNumber: "SF/A+B 12", shippedOn: "2026-01-01", ...overrides },
  });
  const exportCsv = (ids: string[], role = "merchant") => request.post(`${api}/shipping/export`, {
    headers: auth(role), data: { orderIds: ids },
  });
  const first = await create("A");
  const second = await create("B");
  const pending = await create("PENDING");
  expect((await ship(pending.id)).status()).toBe(409);
  await confirm(first.id);
  await confirm(second.id);
  // The legacy fixture is confirmed but has no lines.
  await confirm(fixture.orderId);
  expect((await ship(fixture.orderId)).status()).toBe(409);
  expect((await ship(first.id, "other")).status()).toBe(404);
  expect((await ship(first.id, "agent")).status()).toBe(404);
  expect((await ship(first.id, "admin")).status()).toBe(403);
  expect((await ship(first.id, "merchant", { shippedOn: "2026-02-31" })).status()).toBe(400);
  expect((await ship(first.id, "merchant", { carrierId: "unknown-carrier" })).status()).toBe(400);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] });
  try {
    await context.addCookies([{ name: cookie, value: fixture.sessions.merchant, url: origin }]);
    const page = await context.newPage();
    await page.goto(`${origin}${workspace}/livraisons`);
    await expect(page.getByRole("heading", { name: "Prêtes à expédier" })).toBeVisible();
    const firstRow = page.getByRole("listitem").filter({ hasText: first.reference });
    const secondRow = page.getByRole("listitem").filter({ hasText: second.reference });
    await expect(secondRow).toBeVisible();
    await expect(page.getByText(pending.reference, { exact: true })).toHaveCount(0);
    await expect(page.getByText("TEST-AFFECTEE", { exact: true })).toHaveCount(0);
    await firstRow.getByRole("button", { name: "Copier les informations pour le transporteur" }).click();
    await expect(page.getByRole("status")).toHaveText("Informations copiées.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("125.75 MAD à encaisser");
    const singleDownload = page.waitForEvent("download");
    await firstRow.getByRole("button", { name: "Exporter le CSV" }).click();
    expect((await singleDownload).suggestedFilename()).toBe("sellflow-expeditions.csv");
    await firstRow.getByRole("checkbox").check();
    await secondRow.getByRole("checkbox").check();
    const bulkDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exporter la sélection (2)" }).click();
    expect((await bulkDownload).suggestedFilename()).toBe("sellflow-expeditions.csv");

    const csv = await exportCsv([second.id, first.id, first.id]);
    expect(csv.status()).toBe(200);
    const csvText = await csv.text();
    expect(csvText).toContain(`"'+212600123456";"Rue ""Atlas""; entrée 2"`);
    expect(csvText.match(new RegExp(first.reference, "g"))).toHaveLength(1);
    expect(csvText).toContain(second.reference);
    expect((await exportCsv([pending.id, first.id])).status()).toBe(409);
    expect((await exportCsv([first.id], "other")).status()).toBe(404);
    expect((await request.get(`${api}/orders/${first.id}/carrier-info`, { headers: auth("agent") })).status()).toBe(404);

    await firstRow.getByRole("link", { name: "Préparer l’expédition" }).click();
    await expect(page.getByRole("heading", { name: "Expédition et livraison" })).toBeVisible();
    await page.getByRole("combobox", { name: "Transporteur", exact: true }).selectOption(carrierId, { timeout: 7000 });
    await page.getByLabel("Numéro de suivi").fill("SF/A+B 12");
    await page.getByLabel("Date d’expédition").fill("2026-01-01");
    const browserShipment = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/shipment"));
    const submit = page.getByRole("button", { name: "Enregistrer l’expédition" }).click();
    const [, ui, concurrent] = await Promise.all([submit, browserShipment, ship(first.id)]);
    expect([ui.status(), concurrent.status()].sort()).toEqual([200, 409]);
    if (!ui.ok()) await page.reload();
    await expect(page.getByRole("link", { name: "Suivre le colis" })).toHaveAttribute("href", "https://carrier.example.test/colis?id=SF%2FA%2BB%2012");
    await expect(page.locator("time[datetime='2026-01-01']")).toHaveText("01/01/2026");
    expect((await ship(second.id)).status()).toBe(409);

    const change = (status: string, expectedStatus: string, correction = false, reason?: string) =>
      request.patch(`${api}/orders/${first.id}/shipment`, { headers: auth(), data: { status, expectedStatus, correction, reason } });
    expect((await change("RETURNED", "SHIPPED")).status()).toBe(409);
    await page.getByRole("combobox", { name: "Nouveau statut" }).selectOption("IN_TRANSIT", { timeout: 7000 });
    await page.getByRole("button", { name: "Mettre à jour le statut" }).click();
    await expect(page.getByText("Livraison · En transit", { exact: true })).toBeVisible();
    expect((await change("FAILED", "SHIPPED")).status()).toBe(409);
    expect((await change("FAILED", "IN_TRANSIT")).status()).toBe(200);
    expect((await change("RETURNED", "FAILED")).status()).toBe(200);
    expect((await change("IN_TRANSIT", "RETURNED")).status()).toBe(409);
    expect((await change("DELIVERED", "RETURNED", true, "   ")).status()).toBe(400);
    expect((await change("NOT_SHIPPED", "RETURNED", true, "Motif")).status()).toBe(409);
    await page.reload();
    await page.getByText("Corriger exceptionnellement le statut final", { exact: true }).click();
    await page.getByRole("combobox", { name: "Statut corrigé" }).selectOption("DELIVERED", { timeout: 7000 });
    await page.getByLabel("Motif de la correction").fill("La remise du colis a été vérifiée.");
    await page.getByRole("button", { name: "Appliquer la correction" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirmer", exact: true }).click();
    await expect(page.getByText("La remise du colis a été vérifiée.")).toBeVisible();
    expect((await change("IN_TRANSIT", "DELIVERED")).status()).toBe(409);

    const detail = await (await request.get(`${api}/orders/${first.id}`, { headers: auth() })).json();
    expect(detail.order).toMatchObject({ confirmationStatus: "CONFIRMED", deliveryStatus: "DELIVERED", codStatus: "NOT_COLLECTED" });
    expect(detail.order.history.filter((event: { event: string }) => event.event.startsWith("DELIVERY_")).map((event: {
      event: string; previousDelivery: string; nextDelivery: string; actorMembershipId: string; note: string;
    }) => [event.event, event.previousDelivery, event.nextDelivery, event.actorMembershipId])).toEqual([
      ["DELIVERY_CHANGED", "NOT_SHIPPED", "SHIPPED", `${fixture.run}-m-merchant`],
      ["DELIVERY_CHANGED", "SHIPPED", "IN_TRANSIT", `${fixture.run}-m-merchant`],
      ["DELIVERY_CHANGED", "IN_TRANSIT", "FAILED", `${fixture.run}-m-merchant`],
      ["DELIVERY_CHANGED", "FAILED", "RETURNED", `${fixture.run}-m-merchant`],
      ["DELIVERY_CORRECTED", "RETURNED", "DELIVERED", `${fixture.run}-m-merchant`],
    ]);
    await page.goto(`${origin}${workspace}/livraisons`);
    await expect(secondRow).toBeVisible();
    await expect(firstRow).toHaveCount(0);
    expect((await exportCsv([first.id])).status()).toBe(409);
  } finally { await context.close(); }
});
