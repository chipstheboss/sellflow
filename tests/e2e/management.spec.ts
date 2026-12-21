import { expect, test } from "@playwright/test";

const encoded = process.env.SELLFLOW_MANAGEMENT_TEST_FIXTURES;
const fixture = encoded ? JSON.parse(encoded) as {
  run: string; companyId: string; otherCompanyId: string; email: string; sessions: Record<string, string>;
} : null;

test("merchant manages stores, transporters, channel templates and team access", async ({ browser, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable management fixtures.");
  if (!fixture || !baseURL) return;
  const origin = new URL(baseURL).origin;
  const cookie = new URL(baseURL).protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const as = (role: string) => ({ Origin: origin, Cookie: `${cookie}=${fixture.sessions[role]}` });
  const endpoint = `/api/companies/${fixture.companyId}`;
  const storeId = `${fixture.run}-store`;
  const other = `/api/companies/${fixture.otherCompanyId}`;
  const agentId = `${fixture.run}-m-agent`;
  const initial = await request.get(`${endpoint}/settings`, { headers: as("merchant") });
  expect(initial.status()).toBe(200);
  expect((await request.get(`${endpoint}/settings`)).status()).toBe(401);
  expect((await request.get(`${endpoint}/settings`, { headers: as("admin") })).status()).toBe(403);
  expect((await request.get(`${endpoint}/settings`, { headers: as("agent") })).status()).toBe(404);
  expect((await request.get(`${endpoint}/settings`, { headers: as("other") })).status()).toBe(404);
  expect((await request.patch(`${other}/stores/${storeId}`, { headers: as("other"), data: { active: false } })).status()).toBe(404);
  expect((await request.patch(`${endpoint}/stores/${storeId}`, { headers: as("agent"), data: { active: false } })).status()).toBe(404);
  expect((await request.patch(`${endpoint}/members/${fixture.run}-m-merchant`, { headers: as("merchant"), data: { active: false } })).status()).toBe(409);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: cookie, value: fixture.sessions.merchant, url: origin }]);
  const page = await context.newPage();
  const confirm = () => page.getByRole("dialog").getByRole("button", { name: "Confirmer", exact: true }).click();
  try {
    await page.goto(origin + `/espace/${fixture.companyId}`);
    await page.getByRole("button", { name: "Ouvrir le menu" }).click();
    await page.getByRole("link", { name: "Gérer l’entreprise" }).click();
    await expect(page.getByRole("heading", { name: "Entreprise et équipe" })).toBeVisible();
    await page.getByLabel("Nom de l’entreprise").fill("Entreprise renommée");
    await page.getByRole("button", { name: "Enregistrer l’entreprise" }).click();
    await expect(page.getByText("Nom de l’entreprise enregistré.")).toBeVisible();

    await page.getByRole("link", { name: "Nouvelle boutique" }).click();
    await page.getByLabel("Nom de la boutique").fill("Boutique du Centre");
    await page.getByLabel("Ville", { exact: true }).fill("Casablanca");
    await page.getByLabel("Adresse", { exact: true }).fill("15 rue des Artisans");
    await page.getByLabel("Téléphone").fill("+212 600 000 012");
    await page.getByLabel("E-mail de contact").fill("contact@boutique.example.test");
    await page.getByLabel("Nom d’expéditeur").fill("Boutique Centre");
    await expect(page.getByLabel("E-mail", { exact: true })).toBeChecked();
    await page.getByLabel("Téléverser une image").setInputFiles({
      name: "logo.png", mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAFUlEQVQYlWNQLYsliBhGFTEMwiAAAOJEi4Gn+P81AAAAAElFTkSuQmCC", "base64"),
    });
    await page.getByRole("button", { name: "Créer la boutique" }).click();
    await expect(page.getByRole("heading", { name: "Boutique du Centre", exact: true })).toBeVisible();
    await expect(page.getByText("Boutique créée.", { exact: true })).toBeVisible();
    const shop = new URL(page.url()).pathname.split("/").at(-1);
    const shopApi = `${endpoint}/stores/${shop}`;
    const profile = await (await request.get(shopApi, { headers: as("merchant") })).json();
    expect(profile.confirmationChannels.sort()).toEqual(["EMAIL"]);
    expect(profile.logoUrl).toMatch(/^data:image\/png;base64,/);
    expect(profile.contactPhone).toBe("+212600000012");

    const logoPath = `/api/boutiques/${shop}/logo`;
    expect((await request.get(logoPath)).status()).toBe(404);
    await page.getByRole("button", { name: "Publier la vitrine" }).click();
    await expect(page.getByRole("link", { name: "Ouvrir la vitrine publique" })).toBeVisible();
    const logoFile = await request.get(logoPath);
    expect(logoFile.status()).toBe(200);
    expect(logoFile.headers()["content-type"]).toBe("image/png");
    expect(logoFile.headers()["cache-control"]).toBe("no-store");
    const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
    try {
      await guest.goto(origin + `/boutiques/${shop}`);
      const logo = guest.getByRole("img", { name: "Logo de Boutique du Centre" });
      await expect(logo).toBeVisible();
      await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
      expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

      const externalLogo = "https://logo.example.test/boutique.png";
      const logoBytes = await logoFile.body();
      await guest.route(externalLogo, (route) => route.fulfill({ contentType: "image/png", body: logoBytes }));
      await page.getByLabel("URL du logo").fill(externalLogo);
      const savedLogo = page.waitForResponse((res) => res.request().method() === "PATCH" && res.url().endsWith(shopApi));
      await page.getByRole("button", { name: "Enregistrer la boutique" }).click();
      expect((await savedLogo).status()).toBe(200);
      await guest.reload();
      await expect(logo).toHaveAttribute("src", externalLogo);
    } finally {
      await guest.close();
    }

    await page.getByRole("button", { name: "Retirer la vitrine" }).click();
    await expect(page.getByRole("button", { name: "Publier la vitrine" })).toBeVisible();
    expect((await request.get(logoPath)).status()).toBe(404);

    await page.getByLabel("Ville", { exact: true }).fill("Rabat");
    await page.getByRole("button", { name: "Enregistrer la boutique" }).click();
    await expect(page.getByText("Boutique enregistrée.")).toBeVisible();

    await page.getByLabel("Nom du transporteur").fill("Atlas Livraison");
    await page.getByLabel("Site web").fill("https://atlas.example.test");
    await page.getByLabel("URL de suivi").fill("https://atlas.example.test/suivi/{trackingNumber}");
    await page.getByRole("button", { name: "Ajouter un transporteur" }).click();
    await expect(page.getByText("Atlas Livraison · Actif")).toBeVisible();
    const { carriers } = await (await request.get(shopApi, { headers: as("merchant") })).json();
    expect(carriers[0].websiteUrl).toBe("https://atlas.example.test/");
    expect((await request.patch(`${endpoint}/stores/${storeId}/carriers/${carriers[0].id}`, {
      headers: as("merchant"), data: { active: false },
    })).status()).toBe(404);

    const templates = page.getByRole("region", { name: "Modèles de messages" });
    const emailTemplate = templates.locator(".management-template-group").filter({ has: page.getByRole("heading", { name: "E-mail", exact: true }) });
    await emailTemplate.getByText("Demande de confirmation · Par défaut").click();
    const message = emailTemplate.getByRole("textbox", { name: "Message", exact: true });
    await message.fill("Bonjour {{variableInconnue}}.");
    await emailTemplate.getByRole("button", { name: "Enregistrer le modèle" }).click();
    await expect(emailTemplate.getByRole("alert")).toContainText("Variable inconnue");
    await message.fill("Bonjour {{customerName}} : {{confirmationLink}}");
    await emailTemplate.getByRole("button", { name: "Enregistrer le modèle" }).click();
    await expect(emailTemplate.getByText("Modèle enregistré.")).toBeVisible();

    await page.getByRole("link", { name: "Retour à la gestion de l’entreprise" }).click();
    await expect(page.getByText("Boutique du Centre", { exact: true })).toBeVisible();
    await expect(page.getByText("Boutique fictive", { exact: true })).toBeVisible();
    await page.getByLabel("Adresse e-mail du destinataire").fill(fixture.email);
    await page.getByRole("button", { name: "Envoyer l’invitation" }).click();
    await expect(page.getByText(fixture.email, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Révoquer" }).click();
    await confirm();
    await expect(page.getByText("Aucune invitation en attente.")).toBeVisible();
    const mailbox = process.env.SELLFLOW_MAILPIT_URL ?? "http://localhost:8025";
    const search = await request.get(`${mailbox}/api/v1/search?query=${encodeURIComponent("to:" + fixture.email)}`);
    const { messages } = await search.json() as { messages: { ID: string }[] };
    expect(messages).toHaveLength(1);
    const mail = await request.get(`${mailbox}/api/v1/message/${messages[0].ID}`);
    const { Text } = await mail.json() as { Text: string };
    const token = Text.match(/\/invitation#([A-Za-z0-9_-]{43})/)?.[1];
    expect(token).toBeTruthy();
    expect((await request.post("/api/invitations/accept", {
      headers: as("invitee"), data: { token },
    })).status()).toBe(404);

    const agent = page.getByRole("listitem").filter({ hasText: "SellFlow auth test agent" });
    await agent.getByLabel("Rôle").selectOption("MERCHANT");
    await agent.getByRole("button", { name: "Modifier le rôle" }).click();
    await confirm();
    await expect(agent.getByText("Rôle enregistré.")).toBeVisible();
    await expect.poll(async () => (await request.get(`${endpoint}/settings`, { headers: as("agent") })).status()).toBe(200);
    await agent.getByRole("button", { name: "Désactiver le membre" }).click();
    await confirm();
    await expect(agent.getByText("Accès désactivé.")).toBeVisible();
    expect((await request.get(`${endpoint}/orders`, { headers: as("agent") })).status()).toBe(404);
    expect((await request.patch(`${other}/members/${agentId}`, {
      headers: as("other"), data: { active: true },
    })).status()).toBe(404);

    await page.getByRole("link", { name: "Configurer Boutique fictive" }).click();
    await page.getByRole("button", { name: "Désactiver la boutique" }).click();
    await confirm();
    await expect(page.getByText("Boutique désactivée.")).toBeVisible();
    await page.getByRole("link", { name: "Retour à la gestion de l’entreprise" }).click();
    await expect(page.getByText(/Désactivée · 2 commande/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally {
    await context.close();
  }
});
