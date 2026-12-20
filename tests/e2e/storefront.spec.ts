import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const encoded = process.env.SELLFLOW_STOREFRONT_TEST_FIXTURES;
const fixture = encoded ? JSON.parse(encoded) as { run: string; companyId: string; sessions: Record<string, string> } : null;

test("a client checkout sends one confirmation to the verified address without seller action", async ({ page, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable database fixtures and a Mailpit stack.");
  if (!fixture || !baseURL) return;
  test.setTimeout(70000);

  const origin = new URL(baseURL).origin;
  const name = baseURL.startsWith("https:") ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const auth = (role: string) => ({ Origin: origin, Cookie: name + "=" + fixture.sessions[role] });
  const storeId = fixture.run + "-store";
  const path = "/boutiques/" + storeId;
  const checkout = "/api" + path + "/commandes";
  const api = "/api/companies/" + fixture.companyId;
  const shopApi = api + "/stores/" + storeId;
  const catalogue = shopApi + "/catalogue";
  const storeName = "Papeterie de recette " + fixture.run.slice(-12);
  const verifiedEmail = "new@" + fixture.run + ".example.test";
  const save = (role: string, data: object) => request.post(catalogue, { data, headers: auth(role) });

  await page.goto("/connexion");
  await expect(page.getByRole("button", { name: "Se connecter comme client" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Se connecter comme vendeur" })).toBeVisible();
  expect((await request.get(path)).status()).toBe(404);
  const config = await request.patch(shopApi, { headers: auth("merchant"), data: {
    name: storeName, city: "Rabat", address: "Adresse de test", contactEmail: "seller@example.test",
    contactPhone: "+212600123000", confirmationChannels: ["EMAIL"],
  } });
  expect(config.status()).toBe(200);

  const notebook = { name: "Carnet relié", description: "Couverture bleue", price: "124.50", active: true };
  expect((await save("new", notebook)).status()).toBe(404);
  expect((await save("agent", notebook)).status()).toBe(404);
  expect((await save("other", notebook)).status()).toBe(404);
  const created = await save("merchant", notebook);
  expect(created.status()).toBe(200);
  const { id } = await created.json() as { id: string };
  expect((await save("merchant", { ...notebook, imageUrl: "http://catalogue.example.test/photo.png" })).status()).toBe(400);
  expect((await save("merchant", { ...notebook, name: "Produit masqué", active: false })).status()).toBe(200);
  const photo = "https://catalogue.example.test/photo.png";
  const photoBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAFUlEQVQYlWNQLYsliBhGFTEMwiAAAOJEi4Gn+P81AAAAAElFTkSuQmCC", "base64");
  await page.route(photo, (route) => route.fulfill({ contentType: "image/png", body: photoBytes }));

  await page.context().addCookies([{ name, value: fixture.sessions.merchant, url: origin }]);
  await page.goto("/espace/" + fixture.companyId + "/boutiques/" + storeId);
  const productEditor = page.locator("details").filter({ has: page.getByText("Carnet relié · 124.50 MAD · Disponible", { exact: true }) });
  await productEditor.locator("summary").click();
  await productEditor.getByLabel("Lien HTTPS de la photo").fill(photo);
  await productEditor.getByRole("button", { name: "Enregistrer le produit" }).click();
  await expect(productEditor.getByRole("status")).toHaveText("Produit mis à jour.");
  const legacyUpdate = await request.patch(catalogue, { headers: auth("merchant"), data: { ...notebook, productId: id } });
  expect(legacyUpdate.status()).toBe(200);

  const newProduct = page.locator("details").filter({ has: page.getByText("Nouveau produit", { exact: true }) });
  await newProduct.locator("summary").click();
  await newProduct.getByLabel("Nom du produit").fill("Stylo photo");
  await newProduct.getByLabel("Prix (MAD)").fill("35.00");
  await newProduct.getByLabel("Téléverser une photo").setInputFiles({ name: "stylo.png", mimeType: "image/png", buffer: photoBytes });
  await expect(newProduct.getByRole("img", { name: "Aperçu de la photo du produit" })).toBeVisible();
  const photoCreation = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith(catalogue));
  await newProduct.getByRole("button", { name: "Ajouter le produit" }).click();
  const { id: photoProductId, hasPhoto } = await (await photoCreation).json() as { id: string; hasPhoto: boolean };
  expect(hasPhoto).toBe(true);

  const publicPhotoUrl = "/api" + path + "/produits/" + photoProductId + "/photo";
  const privatePhotoUrl = catalogue + "/" + photoProductId + "/photo";
  expect((await request.get(publicPhotoUrl)).status()).toBe(404);
  expect((await request.get(privatePhotoUrl)).status()).toBe(401);
  expect((await request.get(privatePhotoUrl, { headers: auth("other") })).status()).toBe(404);
  const privatePhoto = await request.get(privatePhotoUrl, { headers: auth("merchant") });
  expect(privatePhoto.status()).toBe(200);
  expect(privatePhoto.headers()["content-type"]).toBe("image/webp");

  await page.getByRole("button", { name: "Publier la vitrine" }).click();
  const publicLink = page.getByRole("link", { name: "Ouvrir la vitrine publique" });
  await expect(publicLink).toHaveAttribute("href", path);
  await publicLink.click();
  await expect(page.getByRole("heading", { name: "Carnet relié" })).toBeVisible();
  const productPhoto = page.getByRole("img", { name: "Carnet relié" });
  await expect(productPhoto).toHaveAttribute("src", photo);
  await expect.poll(() => productPhoto.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const uploadedPhoto = page.getByRole("img", { name: "Stylo photo" });
  await expect.poll(() => uploadedPhoto.evaluate((image: HTMLImageElement) => image.src)).toBe(origin + publicPhotoUrl);
  await expect.poll(() => uploadedPhoto.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText("Produit masqué")).toHaveCount(0);

  const valid = {
    checkoutId: randomUUID(),
    name: "Client de recette", email: "unverified@example.test", phone: "+212600123456", address: "12 rue de la recette", city: "Rabat",
    items: [{ productId: id, quantity: 2, price: "124.50" }],
  };
  expect((await request.post(checkout, { data: valid })).status()).toBe(401);
  expect((await request.post(checkout, { data: valid, headers: auth("admin") })).status()).toBe(403);
  const priceMismatch = await request.post(checkout, { headers: auth("new"),
    data: { ...valid, items: [{ productId: id, quantity: 2, price: "1.00" }] },
  });
  expect(priceMismatch.status()).toBe(409);

  await page.context().addCookies([{ name, value: fixture.sessions.new, url: origin }]);
  await page.goto("/connexion");
  await page.getByRole("link", { name: "Continuer comme client" }).click();
  await page.getByRole("link", { name: "Voir la boutique " + storeName }).click();
  await expect(page.getByLabel("E-mail vérifié")).toHaveValue(verifiedEmail);
  await expect(page.getByLabel("E-mail vérifié")).toHaveJSProperty("readOnly", true);
  const desktop = page.viewportSize()!;
  await page.setViewportSize({ width: 360, height: 800 });
  await page.locator(".storefront-menu summary").click();
  await expect(page.locator(".storefront-menu-panel").getByText("Toutes les boutiques")).toBeVisible();
  await page.locator(".storefront-menu summary").click();
  await page.getByLabel("Quantité pour Carnet relié").fill("2");
  const cart = page.locator(".storefront-mobile-cart");
  await expect(cart).toBeVisible();
  await expect(cart).toContainText("249");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await cart.getByRole("link").click();
  await expect(page.locator("#checkout-title")).toBeInViewport();
  await page.setViewportSize(desktop);
  await expect(cart).toBeHidden();
  await page.getByLabel("Nom complet").fill(valid.name);
  await page.getByLabel("Téléphone").fill(valid.phone);
  await page.getByLabel("Adresse de livraison").fill(valid.address);
  await page.getByLabel("Ville").fill(valid.city);
  await expect(page.getByText("249,00 MAD", { exact: true }).filter({ visible: true })).toHaveCount(2);
  const sent = page.waitForRequest((outgoing) => outgoing.url().endsWith(checkout) && outgoing.method() === "POST");
  await page.getByRole("button", { name: "Passer la commande" }).click();
  const payload = (await sent).postDataJSON();
  const retry = await request.post(checkout, { headers: auth("new"), data: { ...payload, email: valid.email } });
  expect(retry.status()).toBe(200);
  const { reference } = await retry.json() as { reference: string };
  const changed = await request.post(checkout, {
    headers: auth("new"), data: { ...payload, items: [{ productId: id, quantity: 3, price: "124.50" }] },
  });
  expect(changed.status()).toBe(409);
  expect((await changed.json()).error).toContain("déjà enregistrée");
  const originalRetry = await request.post(checkout, { headers: auth("new"), data: payload });
  expect(originalRetry.status()).toBe(200);
  expect(await originalRetry.json()).toMatchObject({ reference });
  await expect(page.getByRole("heading", { name: "Commande enregistrée" })).toBeVisible();
  await expect(page.getByText(reference, { exact: true })).toBeVisible();
  expect((await request.get(api + "/orders", { headers: auth("new") })).status()).toBe(404);

  const result = await request.get(api + "/orders?q=" + reference, { headers: auth("merchant") });
  expect(result.status()).toBe(200);
  const { orders } = await result.json() as { orders: { id: string }[] };
  expect(orders).toHaveLength(1);
  const orderApi = api + "/orders/" + orders[0].id;
  const mailbox = process.env.SELLFLOW_MAILPIT_URL ?? "http://localhost:8025";
  const searchMail = async () => {
    const mail = await request.get(mailbox + "/api/v1/search?query=" + encodeURIComponent("to:" + verifiedEmail));
    return (await mail.json()).messages as { ID: string }[];
  };
  await expect.poll(async () => {
    const response = await request.get(orderApi + "/confirmation", { headers: auth("merchant") });
    return (await response.json()).job?.status;
  }, { timeout: 20000 }).toBe("COMPLETED");
  const received = await searchMail();
  expect(received).toHaveLength(1);
  const email = await request.get(mailbox + "/api/v1/message/" + received[0].ID);
  const body = (await email.json()).Text as string;
  expect(body).toContain(storeName);
  expect(body).toContain(reference);
  const link = body.match(/https?:\/\/[^\s]+\/confirmation#[A-Za-z0-9_-]{43}/)?.[0];
  expect(link).toBeDefined();

  const before = await request.get(orderApi, { headers: auth("merchant") });
  expect((await before.json()).order).toMatchObject({
    codAmount: "249", source: "STOREFRONT", confirmationStatus: "PENDING", customer: { email: verifiedEmail },
  });
  await page.context().clearCookies();
  await page.goto(link!);
  await page.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Valider la confirmation" })).toBeVisible();
  const pending = await request.get(orderApi, { headers: auth("merchant") });
  expect((await pending.json()).order.confirmationStatus).toBe("PENDING");
  await page.getByRole("button", { name: "Valider ma décision" }).click();
  await expect(page.getByRole("heading", { name: "Commande confirmée" })).toBeVisible();

  const after = await request.get(orderApi, { headers: auth("merchant") });
  expect((await after.json()).order.confirmationStatus).toBe("CONFIRMED");
  const details = {
    name: valid.name, phone: valid.phone, address: valid.address, city: valid.city, email: verifiedEmail,
    items: [{ label: "Carnet relié", quantity: 2, unitPrice: "124.50" }], codAmount: "249.00",
  };
  for (const changed of [
    { ...details, codAmount: "250.00" },
    { ...details, items: [{ ...details.items[0], quantity: 3 }] },
  ]) expect((await request.patch(orderApi, { headers: auth("merchant"), data: changed })).status()).toBe(409);
  const address = "18 rue de la recette";
  expect((await request.patch(orderApi, { headers: auth("merchant"), data: { ...details, address } })).status()).toBe(200);
  expect((await request.patch(orderApi, {
    headers: auth("merchant"), data: { internalNote: "Note après confirmation" },
  })).status()).toBe(200);
  const savedOrder = await request.get(orderApi, { headers: auth("merchant") });
  expect((await savedOrder.json()).order).toMatchObject({
    confirmationStatus: "CONFIRMED", codAmount: "249", shippingAddress: address, internalNote: "Note après confirmation",
    items: [{ label: "Carnet relié", quantity: 2 }],
  });
  expect(await searchMail()).toHaveLength(1);
  const unpublish = await request.patch(catalogue, { headers: auth("merchant"), data: { published: false } });
  expect(unpublish.status()).toBe(200);
  expect((await request.get(path)).status()).toBe(404);
  expect((await request.get(publicPhotoUrl)).status()).toBe(404);
  expect((await request.post(checkout, { headers: auth("new"), data: valid })).status()).toBe(404);
});
