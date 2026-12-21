import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const encoded = process.env.SELLFLOW_LOCATION_TEST_FIXTURES;
const fixture = encoded ? JSON.parse(encoded) as { run: string; companyId: string; sessions: Record<string, string> } : null;
const mapTile = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lMcAAAAASUVORK5CYII=", "base64");

test("storefront order goes from email confirmation through courier tracking to COD settlement", async ({ browser, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable GPS fixtures.");
  if (!fixture || !baseURL) return;
  test.setTimeout(210000);
  const origin = new URL(baseURL).origin;
  const name = "next-auth.session-token";
  const auth = (role: string) => ({ Origin: origin, Cookie: `${name}=${fixture.sessions[role]}` });
  const rawLocation = { latitude: 34.020643, longitude: -6.841651 };
  const nextLocation = { latitude: 34.021839, longitude: -6.842713 };
  const company = `/api/companies/${fixture.companyId}`;
  const storeId = `${fixture.run}-store`;
  const store = `${company}/stores/${storeId}`;
  const driverId = `${fixture.run}-m-agent`;
  const merchant = auth("merchant");
  const customer = auth("new");
  const driver = auth("agent");

  expect((await request.patch(`${company}/members/${driverId}`, { headers: merchant, data: { role: "DRIVER" } })).status()).toBe(200);
  const product = await request.post(store + "/catalogue", {
    headers: merchant, data: { name: "Produit GPS", description: "", price: "249.00", active: true },
  });
  expect(product.status()).toBe(200);
  const { id: productId } = await product.json();
  expect((await request.patch(store + "/catalogue", { headers: merchant, data: { published: true } })).status()).toBe(200);

  const order = await request.post(`/api/boutiques/${storeId}/commandes`, {
    headers: customer, data: {
      checkoutId: randomUUID(), name: "Client GPS", phone: "+212600123456", address: "Adresse de recette", city: "Rabat",
      items: [{ productId, quantity: 1, price: "249.00" }],
    },
  });
  expect(order.status()).toBe(200);
  const { reference } = await order.json();
  const { orders } = await (await request.get(`${company}/orders?q=${reference}`, { headers: merchant })).json();
  const orderId = orders[0].id;
  const orderApi = `${company}/orders/${orderId}`;
  const shipment = orderApi + "/shipment";
  const locationApi = shipment + "/location";
  const tracking = `/mes-commandes/${reference}`;

  const carrier = await request.post(store + "/carriers", { headers: merchant, data: { name: "Livraison GPS interne" } });
  expect(carrier.status()).toBe(200);
  const { id: carrierId } = await carrier.json();
  const mailbox = process.env.SELLFLOW_MAILPIT_URL ?? "http://localhost:8025";
  const verifiedEmail = "new@" + fixture.run + ".example.test";
  const findMessages = async () => {
    const result = await request.get(mailbox + "/api/v1/search?query=" + encodeURIComponent("to:" + verifiedEmail));
    expect(result.ok()).toBe(true);
    return (await result.json()).messages as { ID: string }[];
  };
  await expect.poll(findMessages, { timeout: 20000 }).toHaveLength(1);
  const [message] = await findMessages();
  const email = await request.get(mailbox + "/api/v1/message/" + message.ID);
  const body = (await email.json()).Text as string;
  expect(body).toContain(reference);
  const link = body.match(/https?:\/\/[^\s]+\/confirmation#[A-Za-z0-9_-]{43}/)?.[0];
  expect(link).toBeDefined();

  const confirmationContext = await browser.newContext();
  try {
    const page = await confirmationContext.newPage();
    await page.goto(link!);
    await page.getByRole("button", { name: "Confirmer", exact: true }).click();
    await page.getByRole("button", { name: "Valider ma décision" }).click();
    await expect(page.getByRole("heading", { name: "Commande confirmée" })).toBeVisible();
  } finally {
    await confirmationContext.close();
  }

  expect((await request.post(shipment, {
    headers: merchant, data: { carrierId, trackingNumber: "GPS-001", shippedOn: "2026-01-01" },
  })).status()).toBe(200);
  const assign = (driverMembershipId: string | null) => request.put(shipment + "/driver", {
    headers: merchant, data: { driverMembershipId },
  });
  expect((await assign(driverId)).status()).toBe(200);
  expect((await request.post(locationApi, { headers: driver, data: rawLocation })).status()).toBe(409);
  const merchantPage = await (await contextFor("merchant")).newPage();
  await merchantPage.goto(`/espace/${fixture.companyId}/commandes/${orderId}`);
  await expect(merchantPage.getByText("Livraison · Expédiée")).toBeVisible();
  expect((await request.patch(shipment + "/driver", {
    headers: driver, data: { status: "IN_TRANSIT", expectedStatus: "SHIPPED" },
  })).status()).toBe(200);
  await expect(merchantPage.getByText("Livraison · En transit")).toBeVisible({ timeout: 12000 });
  expect((await request.post(locationApi, { headers: driver, data: { latitude: 91, longitude: 10 } })).status()).toBe(400);
  expect((await request.get("/api" + tracking)).status()).toBe(401);
  expect((await request.get("/api" + tracking, { headers: auth("other") })).status()).toBe(404);
  expect((await request.get(locationApi, { headers: customer })).status()).toBe(404);
  expect((await request.get(locationApi, { headers: driver })).status()).toBe(404);
  expect((await request.post(locationApi, { headers: auth("other"), data: rawLocation })).status()).toBe(404);
  const sellerLocation = async () => (await (await request.get(locationApi, { headers: merchant })).json()).location;
  const clientSnapshot = async () => (await (await request.get("/api" + tracking, { headers: customer })).json());
  expect(await sellerLocation()).toBeNull();

  async function contextFor(role: string, geolocation?: typeof rawLocation) {
    const context = await browser.newContext({ baseURL: origin, viewport: { width: 390, height: 844 }, geolocation });
    await context.addCookies([{ name, value: fixture!.sessions[role], url: origin }]);
    await context.route("https://tile.openstreetmap.org/**", (route) => route.fulfill({ body: mapTile, contentType: "image/png" }));
    return context;
  }
  const driverContext = await contextFor("agent", rawLocation);
  await driverContext.grantPermissions(["geolocation"], { origin });
  const driverPage = await driverContext.newPage();
  await driverPage.goto(`/livreur/${fixture.companyId}`);
  const start = driverPage.getByRole("button", { name: "Partager ma position" });
  const stop = driverPage.getByRole("button", { name: "Arrêter le partage" });
  await start.click();
  await expect(driverPage.getByText(/Position partagée/)).toBeVisible();
  expect(await sellerLocation()).toMatchObject(rawLocation);
  expect(await clientSnapshot()).toMatchObject({
    status: "IN_TRANSIT", trackingNumber: "GPS-001",
    location: { latitude: 34.021, longitude: -6.842 },
    events: expect.arrayContaining([expect.objectContaining({ status: "IN_TRANSIT" })]),
  });

  await driverPage.reload();
  await expect(driverPage.getByText(/Position partagée/)).toBeVisible();
  expect(await sellerLocation()).toMatchObject(rawLocation);

  const merchantMap = merchantPage.getByRole("region", { name: "Carte de la position du livreur" });
  await expect(merchantMap.locator(".leaflet-interactive")).toBeVisible();
  await expect(merchantPage.getByText("Partage actif", { exact: true })).toBeVisible();
  const customerPage = await (await contextFor("new")).newPage();
  await customerPage.goto("/mes-commandes");
  await expect(customerPage.getByText(reference, { exact: true })).toBeVisible();
  await customerPage.getByRole("link", { name: "Suivre la commande" }).click();
  const customerMap = customerPage.getByRole("region", { name: "Carte de la position approximative du colis" });
  await expect(customerMap.locator(".leaflet-interactive")).toBeVisible();
  await expect(customerPage.getByRole("heading", { name: "Étapes du colis" })).toBeVisible();

  await driverContext.setGeolocation(nextLocation);
  await expect.poll(sellerLocation, { timeout: 16000 }).toMatchObject(nextLocation);
  await driverPage.goto("about:blank");
  await expect.poll(sellerLocation, { timeout: 110000, intervals: [3000] }).toMatchObject({ ...nextLocation, stale: true });
  await expect(customerPage.getByText(/Dernière position connue/)).toBeVisible({ timeout: 12000 });
  await expect(merchantPage.getByText(/Dernière position connue/)).toBeVisible({ timeout: 12000 });
  await merchantPage.reload();
  await expect(merchantMap.locator(".leaflet-interactive")).toBeVisible();
  expect(await sellerLocation()).toMatchObject(nextLocation);
  await driverPage.goto(`/livreur/${fixture.companyId}`);
  await start.click();
  await expect(driverPage.getByText(/Position partagée/)).toBeVisible();
  await stop.click();
  await expect.poll(sellerLocation).toBeNull();
  expect((await clientSnapshot()).location).toBeNull();
  await expect(customerMap.locator(".leaflet-interactive")).toHaveCount(0, { timeout: 12000 });
  await expect(customerMap).toBeVisible();

  await start.click();
  await expect(driverPage.getByText(/Position partagée/)).toBeVisible();
  expect((await assign(null)).status()).toBe(200);
  expect(await sellerLocation()).toBeNull();
  expect((await request.post(locationApi, { headers: driver, data: rawLocation })).status()).toBe(404);
  expect((await assign(driverId)).status()).toBe(200);
  await stop.click();
  await driverPage.reload();
  await start.click();
  await expect(driverPage.getByText(/Position partagée/)).toBeVisible();
  await driverPage.getByRole("combobox", { name: "Nouveau statut" }).selectOption("DELIVERED");
  await driverPage.getByRole("button", { name: "Enregistrer le statut" }).click();
  await expect(driverPage.getByText("Livrée", { exact: true })).toBeVisible();
  expect(await sellerLocation()).toBeNull();
  expect(await clientSnapshot()).toMatchObject({ status: "DELIVERED", location: null });
  await expect(customerMap).toHaveCount(0, { timeout: 12000 });
  await expect(merchantPage.getByText("Livraison · Livrée")).toBeVisible({ timeout: 12000 });

  const finance = company + "/finance/" + orderId;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca", dateStyle: "short" }).format(new Date());
  const collection = await request.post(finance + "/collection", {
    headers: merchant, data: { amount: "249.00", collectedOn: today },
  });
  expect(collection.ok()).toBe(true);
  const payout = (amount: string, suffix: string) => request.post(finance + "/payouts", {
    headers: merchant, data: { amount, paidOn: today, reference: reference + suffix },
  });
  const partial = await payout("100.00", "-1");
  expect(partial.ok()).toBe(true);
  expect(await partial.json()).toMatchObject({ status: "PARTIALLY_PAID_OUT", remaining: "149.00" });
  const settled = await payout("149.00", "-2");
  expect(settled.ok()).toBe(true);
  expect(await settled.json()).toMatchObject({ status: "PAID_OUT", paidOut: "249.00", remaining: "0.00" });
});
