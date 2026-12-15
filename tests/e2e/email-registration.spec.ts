import { expect, test, type Browser, type Page } from "@playwright/test";

const encoded = process.env.SELLFLOW_REGISTRATION_TEST_FIXTURES;
const fixture = encoded ? JSON.parse(encoded) as { run: string; sessions: Record<string, string> } : null;
const password = "Mot de passe SellFlow recette 428";

test("email signup verifies the account before client login, seller publishing and driver membership", async ({ browser, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable database fixtures and a Mailpit stack.");
  if (!fixture || !baseURL) return;
  test.setTimeout(90000);

  const origin = new URL(baseURL).origin;
  const mailbox = process.env.SELLFLOW_MAILPIT_URL ?? "http://localhost:8025";
  const mutation = { Origin: origin };
  const mail = async (email: string, subject: string) => {
    const response = await request.get(`${mailbox}/api/v1/search?query=${encodeURIComponent("to:" + email)}`);
    const { messages } = await response.json() as { messages: { ID: string; Subject: string }[] };
    const entry = messages.find(({ Subject }) => Subject.startsWith(subject));
    expect(entry).toBeDefined();
    return (await (await request.get(`${mailbox}/api/v1/message/${entry!.ID}`)).json()).Text as string;
  };
  const createPage = async (runner: Browser) => (await runner.newContext({ baseURL: origin })).newPage();

  async function start(page: Page, role: string, email: string) {
    await page.getByLabel("Nom complet").fill("Compte " + role.toLowerCase());
    await page.getByLabel("Adresse e-mail").fill(email);
    await page.getByLabel("Profil").selectOption(role);
    await page.getByLabel("Créer un mot de passe SellFlow").fill(password);
    const pending = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/inscription");
    await page.getByRole("button", { name: "Envoyer mon code" }).click();
    const sent = await pending;
    expect(sent.status()).toBe(200);
    const { challengeId } = await sent.json();
    await expect(page.getByLabel("Code de vérification")).toBeVisible();
    const body = await mail(email, "Votre code de vérification SellFlow");
    const code = body.match(/SellFlow est (\d{6})/)?.[1];
    expect(code).toBeTruthy();
    return { challengeId, code: code! };
  }

  async function verify(page: Page, code: string, expected: string) {
    await page.getByLabel("Code de vérification").fill(code);
    await page.getByRole("button", { name: "Vérifier et créer mon compte" }).click();
    await expect(page).toHaveURL(origin + expected);
  }

  const clientEmail = `client-${fixture.run}@example.test`;
  const client = await createPage(browser);
  await client.goto("/connexion");
  await client.getByRole("link", { name: "Créer un compte par e-mail" }).click();
  const clientSignup = await start(client, "CLIENT", clientEmail);
  expect((await request.post("/api/connexion", { headers: mutation, data: { email: clientEmail, password } })).status()).toBe(401);
  await client.getByLabel("Code de vérification").fill(clientSignup.code === "000000" ? "000001" : "000000");
  await client.getByRole("button", { name: "Vérifier et créer mon compte" }).click();
  await expect(client.getByRole("alert").filter({ hasText: "Code invalide" })).toBeVisible();
  await verify(client, clientSignup.code, "/boutiques");
  expect((await client.context().cookies()).find(({ name }) => name === "next-auth.session-token")?.httpOnly).toBe(true);
  expect((await request.post("/api/inscription", { headers: mutation, data: { action: "verify", ...clientSignup } })).status()).toBe(400);
  expect((await client.request.post("/api/companies", { headers: mutation, data: { name: "Boutique interdite" } })).status()).toBe(403);
  await client.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(client).toHaveURL(origin + "/connexion");
  await client.getByLabel("Adresse e-mail").fill(clientEmail);
  await client.getByLabel("Mot de passe SellFlow", { exact: true }).fill(password);
  await client.getByRole("button", { name: "Se connecter par e-mail" }).click();
  await expect(client).toHaveURL(origin + "/boutiques");

  const seller = await createPage(browser);
  await seller.goto("/inscription");
  const sellerEmail = `seller-${fixture.run}@example.test`;
  const sellerSignup = await start(seller, "SELLER", sellerEmail);
  await verify(seller, sellerSignup.code, "/demarrage");
  const companyName = "Vendeur recette " + fixture.run.slice(-10);
  await seller.getByLabel("Nom de l’entreprise").fill(companyName);
  await seller.getByRole("button", { name: "Créer mon entreprise" }).click();
  await expect(seller).toHaveURL(/\/espace\/[a-zA-Z0-9_-]+$/);
  const companyId = new URL(seller.url()).pathname.split("/").at(-1)!;
  const company = `/api/companies/${companyId}`;
  const store = await seller.request.post(company + "/stores", { headers: mutation, data: {
    name: "Boutique privée de recette", city: "Rabat", address: "10 rue de Recette", contactPhone: "+212600123456",
    contactEmail: sellerEmail, confirmationChannels: ["EMAIL"],
  } });
  expect(store.status()).toBe(200);
  const { id: storeId } = await store.json();
  const catalogue = `${company}/stores/${storeId}/catalogue`;
  expect((await seller.request.post(catalogue, { headers: mutation, data: {
    name: "Carnet", active: true, description: "", price: "50.00",
  } })).status()).toBe(200);
  const publish = () => seller.request.patch(catalogue, { headers: mutation, data: { published: true } });
  expect((await publish()).status()).toBe(409);
  expect((await request.get("/boutiques/" + storeId)).status()).toBe(404);
  const adminEndpoint = `/api/admin/companies/${companyId}/storefront`;
  expect((await seller.request.patch(adminEndpoint, { headers: mutation, data: { decision: "APPROVED" } })).status()).toBe(403);
  await seller.goto(`/espace/${companyId}/boutiques/${storeId}`);
  await expect(seller.getByText("Publication en attente de validation par l’administrateur.")).toBeVisible();
  await expect(seller.getByRole("button", { name: "Publier la vitrine" })).toBeDisabled();

  const admin = await createPage(browser);
  await admin.context().addCookies([{ url: origin, name: "next-auth.session-token", value: fixture.sessions.admin }]);
  await admin.goto("/administration?q=" + encodeURIComponent(companyName));
  await admin.getByLabel("Profil", { exact: true }).click();
  await expect(admin.locator(".profile-popover")).toContainText("Administrateur");
  await admin.keyboard.press("Escape");
  const review = admin.getByRole("row").filter({ hasText: companyName });
  await review.getByRole("button", { name: "Refuser la publication" }).click();
  await expect(review.getByText("Publication refusée")).toBeVisible();
  expect((await publish()).status()).toBe(409);
  await review.getByRole("button", { name: "Autoriser la vitrine" }).click();
  await expect(review.getByText("Vitrine autorisée")).toBeVisible();
  await seller.reload();
  await seller.getByRole("button", { name: "Publier la vitrine" }).click();
  await expect(seller.getByRole("link", { name: "Ouvrir la vitrine publique" })).toBeVisible();
  await seller.getByLabel("Profil", { exact: true }).click();
  await expect(seller.locator(".profile-popover")).toContainText("Commerçant");
  await seller.keyboard.press("Escape");
  expect((await request.get("/boutiques/" + storeId)).status()).toBe(200);

  const driverEmail = `driver-${fixture.run}@example.test`;
  expect((await seller.request.post(company + "/invitations", {
    headers: mutation, data: { email: driverEmail, role: "DRIVER" },
  })).status()).toBe(200);
  const invitation = await mail(driverEmail, "Invitation SellFlow");
  expect(invitation).toContain("rôle Livreur");
  const path = invitation.match(/\/invitation#[A-Za-z0-9_-]{43}/)?.[0];
  expect(path).toBeDefined();
  const driver = await createPage(browser);
  await driver.goto(path!);
  await driver.getByRole("link", { name: "Se connecter pour continuer" }).click();
  await driver.getByRole("link", { name: "Créer un compte par e-mail" }).click();
  const driverSignup = await start(driver, "CLIENT", driverEmail);
  await verify(driver, driverSignup.code, "/invitation");
  expect((await driver.request.get(company + "/settings")).status()).toBe(404);
  await driver.getByRole("button", { name: "Accepter l’invitation" }).click();
  await expect(driver).toHaveURL(origin + "/livreur/" + companyId);
  await expect(driver.getByRole("heading", { name: "Mes livraisons" })).toBeVisible();
  await driver.getByLabel("Profil", { exact: true }).click();
  await expect(driver.locator(".profile-popover")).toContainText("Livreur");
  await driver.goto("/boutiques");
  await expect(driver.getByText("Espace client", { exact: true })).toBeVisible();
  expect((await driver.request.get(company + "/finance")).status()).toBe(404);
});
