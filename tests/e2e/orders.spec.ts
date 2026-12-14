import { expect, test } from "@playwright/test";
import { columns } from "../../lib/orders/csv";

const encoded = process.env.SELLFLOW_ORDERS_TEST_FIXTURES;
const fixture = encoded ? JSON.parse(encoded) as {
  run: string; companyId: string; otherOrderId: string; orderId: string; sessions: Record<string, string>;
} : null;

function csv(rows: string[][]) {
  return [columns.join(";"), ...rows.map((row) => row.map((cell) => '"' + cell.replaceAll('"', '""') + '"').join(";"))].join("\n");
}

test("COD order flows enforce scope, transitions and safe CSV replays", async ({ browser, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable COD order fixtures.");
  if (!fixture || !baseURL) return;
  test.setTimeout(45000);
  const origin = new URL(baseURL).origin;
  const cookie = new URL(baseURL).protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const auth = (role: string) => ({ Origin: origin, Cookie: `${cookie}=${fixture.sessions[role]}` });
  const companyId = fixture.companyId;
  const api = `/api/companies/${companyId}/orders`;
  const pageBase = `/espace/${companyId}/commandes`;
  const storeId = `${fixture.run}-store`;
  const agentId = `${fixture.run}-m-agent`;
  const body = {
    storeId, name: "Salma Recette", phone: "+212600123456", email: "salma@example.test",
    city: "Rabat", address: "10 rue de la Recette", externalReference: "MAN-001",
    codAmount: "125.75", internalNote: "Contrôle saisie",
    items: [{ label: "Thé", quantity: 2, unitPrice: "50.00" }, { label: "Tasse", quantity: 1, unitPrice: "25.75" }],
  };
  const authMerchant = auth("merchant");
  const shops = `/api/companies/${companyId}/stores`;
  const anotherStore = await request.post(shops, {
    headers: authMerchant, data: {
      name: "Deuxième boutique", city: "Rabat", address: "12 rue de Recette", contactPhone: "+212600000090",
      contactEmail: "boutique@example.test", confirmationChannels: ["EMAIL"],
    },
  });
  expect(anotherStore.status()).toBe(200);
  const { id: anotherStoreId } = await anotherStore.json();
  const saveProduct = (shop: string, name: string, active = true) => request.post(`${shops}/${shop}/catalogue`, {
    headers: authMerchant, data: { name, active, description: "", price: body.items[0].unitPrice },
  });
  const product = await saveProduct(storeId, body.items[0].label);
  expect(product.status()).toBe(200);
  const { id: productId } = await product.json();
  expect((await saveProduct(storeId, "Produit indisponible", false)).status()).toBe(200);
  expect((await saveProduct(anotherStoreId, "Catalogue de la deuxième boutique")).status()).toBe(200);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.addCookies([{ name: cookie, value: fixture.sessions.merchant, url: origin }]);
    const page = await context.newPage();
    await page.goto(origin + pageBase);
    await expect(page.getByRole("link", { name: "Suivante" })).toBeVisible();
    await page.getByRole("link", { name: "Nouvelle commande" }).click();
    await expect(page.getByRole("heading", { name: "Nouvelle commande", exact: true })).toBeVisible();
    const shopSelect = page.getByRole("combobox", { name: "Boutique", exact: true });
    const catalogue = page.getByRole("combobox", { name: "Catalogue · produit 1", exact: true });
    await expect(catalogue).toBeDisabled();
    await shopSelect.selectOption(storeId);
    await expect(catalogue.locator("option")).toHaveText(["Saisie libre ou choix du catalogue", "Thé · 50.00 MAD"]);
    await catalogue.selectOption(productId);
    const productName = page.getByRole("textbox", { name: "Produit 1", exact: true });
    const price = page.getByRole("textbox", { name: "Prix unitaire 1 (MAD)" });
    await expect(productName).toHaveValue("Thé");
    await expect(price).toHaveValue("50.00");
    await expect(price).not.toBeEditable();
    await shopSelect.selectOption(anotherStoreId);
    await expect(productName).toHaveValue("");
    await expect(catalogue.locator("option")).toHaveText(["Saisie libre ou choix du catalogue", "Catalogue de la deuxième boutique · 50.00 MAD"]);
    await shopSelect.selectOption(storeId);
    await catalogue.selectOption(productId);
    await page.getByLabel("Nom du client").fill(body.name);
    await page.getByLabel("Téléphone").fill(body.phone);
    await page.getByLabel("E-mail du client").fill(body.email);
    await page.getByLabel("Ville", { exact: true }).fill(body.city);
    await page.getByLabel("Adresse de livraison").fill(body.address);
    await page.getByRole("button", { name: "Ajouter un produit" }).click();
    await expect(page.getByLabel("Boutique")).toHaveValue(storeId);
    await page.getByRole("spinbutton", { name: "Quantité 1" }).fill("2");
    await page.getByRole("textbox", { name: "Produit 2", exact: true }).fill(body.items[1].label);
    await page.getByRole("textbox", { name: "Prix unitaire 2 (MAD)" }).fill("25,75");
    const cod = page.getByRole("textbox", { name: "Montant COD (MAD)" });
    await expect(cod).toHaveValue(body.codAmount);
    await cod.fill("130.00");
    await page.getByRole("button", { name: "Utiliser le total des produits" }).click();
    await expect(cod).toHaveValue(body.codAmount);
    await page.getByLabel("Référence externe").fill(body.externalReference);
    await page.getByRole("button", { name: "Créer la commande" }).click();
    await expect(page.getByRole("heading", { name: /^SF-/ })).toBeVisible();
    const id = new URL(page.url()).pathname.split("/").at(-1);
    await expect(page.getByRole("heading", { name: "Historique chronologique" })).toBeVisible();
    await expect(page.getByText("Commande saisie manuellement.")).toBeVisible();
    const snapshot = await (await request.get(`${api}/${id}`, { headers: authMerchant })).json();
    expect(snapshot.order.codAmount).toBe("125.75");
    expect(snapshot.order.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: "Thé", quantity: 2, unitPrice: "50" }),
      expect.objectContaining({ label: "Tasse", quantity: 1, unitPrice: "25.75" }),
    ]));

    const selectedLine = { ...body.items[0], productId };
    const wrongStore = await request.post(api, { headers: authMerchant, data: {
      ...body, storeId: anotherStoreId, items: [selectedLine],
    } });
    expect(wrongStore.status()).toBe(409);
    expect((await wrongStore.json()).error).toContain("indisponible");
    const wrongPrice = await request.post(api, { headers: authMerchant, data: {
      ...body, items: [{ ...selectedLine, unitPrice: "49.00" }],
    } });
    expect(wrongPrice.status()).toBe(409);
    expect((await wrongPrice.json()).error).toContain("a changé");
    expect((await request.post(api, { headers: authMerchant, data: body })).status()).toBe(409);
    expect((await request.post(api, { headers: auth("agent"), data: body })).status()).toBe(404);
    expect((await request.get(`${api}/${id}`, { headers: auth("other") })).status()).toBe(404);
    expect((await request.get(`${api}/${id}`, { headers: auth("agent") })).status()).toBe(404);
    expect((await request.get(api, { headers: auth("admin") })).status()).toBe(403);

    const changed = { ...body, address: "20 rue de la Recette", codAmount: "129.90" };
    expect((await request.patch(`${api}/${id}`, { headers: authMerchant, data: changed })).status()).toBe(200);
    expect((await request.patch(`${api}/${fixture.otherOrderId}`, { headers: authMerchant, data: changed })).status()).toBe(409);
    const filtered = await request.get(`${api}?q=600123456&store=${storeId}&confirmation=TO_PROCESS&delivery=NOT_SHIPPED&cod=NOT_COLLECTED`, { headers: authMerchant });
    expect((await filtered.json()).orders.map((order: { id: string }) => order.id)).toEqual([id]);
    const page2 = await (await request.get(`${api}?q=PAGE-&sort=amountAsc&page=2`, { headers: authMerchant })).json();
    expect(page2.total).toBe(22);
    expect(page2.page).toBe(2);
    expect(page2.orders.map((order: { reference: string }) => order.reference)).toEqual(["PAGE-21", "PAGE-22"]);

    const assign = (orderIds: string[], membershipId = agentId) =>
      request.post(`${api}/assignment`, { headers: authMerchant, data: { orderIds, membershipId } });
    expect((await assign([id!, "zzz-inaccessible"])).status()).toBe(404);
    expect((await request.get(`${api}/${id}`, { headers: auth("agent") })).status()).toBe(404);
    expect((await assign([id!], "foreign-agent")).status()).toBe(404);
    expect((await assign([id!, fixture.otherOrderId])).status()).toBe(200);
    expect((await request.get(`${api}/${id}`, { headers: auth("agent") })).status()).toBe(200);

    const decision = (status: string) => request.post(`${api}/${id}/decision`, {
      headers: auth("agent"), data: { status, note: "Appel client vérifié." },
    });
    const results = await Promise.all([decision("CONFIRMED"), decision("CANCELLED")]);
    expect(results.map((result) => result.status()).sort()).toEqual([200, 409]);
    const winner = await results.find((result) => result.ok())!.json();
    expect(await (await decision(winner.status)).json()).toEqual({ status: winner.status, changed: false });
    const stored = await (await request.get(`${api}/${id}`, { headers: authMerchant })).json();
    expect(stored.order.items).toHaveLength(2);
    expect(stored.order.codAmount).toBe("129.9");
    expect(stored.order.history.map((event: { event: string }) => event.event)).toEqual(["CREATED", "UPDATED", "ASSIGNED", "CONFIRMATION_CHANGED"]);
    expect(stored.order.deliveryStatus).toBe("NOT_SHIPPED");
    expect(stored.order.codStatus).toBe("NOT_COLLECTED");

    const template = await request.get(`${api}/template`, { headers: authMerchant });
    expect(template.headers()["content-disposition"]).toContain("sellflow-commandes.csv");
    expect((await request.get(`${api}/template`, { headers: auth("agent") })).status()).toBe(404);
    const products = JSON.stringify(body.items);
    const first = ["", "Client CSV", "+212600123450", "", "Rue Exemple", "Rabat", "29.75", products, ""];
    const invalid = ["", "Client correction", "???", "", "Rue Exemple", "Rabat", "21.00", products, ""];
    const duplicate = ["MAN-001", "Client doublon", "+212600123451", "", "Rue Exemple", "Rabat", "19", products, ""];
    const importCsv = (rows: string[][], batchId?: string) =>
      request.post(`${api}/imports`, { headers: authMerchant, data: { storeId, fileName: "recette.csv", csv: csv(rows), batchId } });
    const response = await importCsv([first, invalid, duplicate]);
    expect(response.status()).toBe(200);
    const report = await response.json();
    expect(report.rows.map((row: { status: string }) => row.status)).toEqual(["ACCEPTED", "REJECTED", "DUPLICATE"]);
    expect(report.rows[1].errorCode).toBeTruthy();
    const replay = await (await importCsv([first, invalid, duplicate])).json();
    expect(replay.id).toBe(report.id);
    expect(replay.rows[0].order.id).toBe(report.rows[0].order.id);

    const fixed = [...invalid];
    fixed[2] = "+212600123452";
    const retried = await (await importCsv([first, fixed, duplicate], report.id)).json();
    expect(retried.rows.map((row: { status: string }) => row.status)).toEqual(["ACCEPTED", "ACCEPTED", "DUPLICATE"]);
    expect(retried.rows[0].order.id).toBe(report.rows[0].order.id);
    const edited = [...first];
    edited[1] = "Ligne acceptée modifiée";
    expect((await importCsv([edited, fixed, duplicate], report.id)).status()).toBe(409);
    expect((await request.get(`${api}/imports/${report.id}`, { headers: auth("other") })).status()).toBe(404);

    const raceA = [...first]; raceA[0] = "RACE-001";
    const raceB = [...fixed]; raceB[0] = "RACE-001";
    const races = await Promise.all([importCsv([raceA]), importCsv([raceB])]);
    for (const result of races) expect(result.status()).toBe(200);
    const reports = await Promise.all(races.map((result) => result.json()));
    expect(reports.map((result) => result.rows[0].status).sort()).toEqual(["ACCEPTED", "DUPLICATE"]);

    await page.goto(origin + `${pageBase}/imports/${report.id}`);
    await expect(page.getByText("2 acceptée(s) · 1 rejetée(s) · 0 en attente")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally {
    await context.close();
  }
});
