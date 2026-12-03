import { expect, test } from "@playwright/test";

const encoded = process.env.SELLFLOW_AUTH_TEST_FIXTURES;
const fixture = encoded ? JSON.parse(encoded) as {
  companyId: string; otherCompanyId: string; orderId: string; otherOrderId: string;
  email: string; sessions: Record<string, string>;
} : null;

test("guests reach the Google page and private APIs refuse anonymous requests", async ({ page, request }) => {
  await page.goto("/administration");
  await expect(page).toHaveURL(/\/connexion\?next=/);
  await expect(page.getByRole("button", { name: "Continuer avec Google" })).toBeVisible();
  expect((await request.get("/api/admin/companies")).status()).toBe(401);
  expect((await request.get("/api/companies/unknown/customers")).status()).toBe(401);
  expect((await request.post("/api/invitations/accept", { data: { token: "invalid" } })).status()).toBe(401);
});

test("verified database sessions enforce role, tenant, assignment and invitation boundaries", async ({ browser, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable database session fixtures and a running Compose stack.");
  if (!fixture || !baseURL) return;
  const url = new URL(baseURL);
  const cookieName = url.protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const auth = (role: string) => ({ Cookie: `${cookieName}=${fixture.sessions[role]}`, Origin: url.origin });
  const base = `/api/companies/${fixture.companyId}`;
  const context = await browser.newContext();
  try {
    for (const [role, destination] of [
      ["merchant", `/espace/${fixture.companyId}`],
      ["agent", `/agent/${fixture.companyId}`],
      ["admin", "/administration"],
      ["new", "/demarrage"],
    ]) {
      await context.addCookies([{ name: cookieName, value: fixture.sessions[role], url: url.origin }]);
      const page = await context.newPage();
      await page.goto(url.origin + "/accueil");
      await expect(page).toHaveURL(url.origin + destination);
      if (role === "agent") {
        await expect(page.getByText("TEST-AFFECTEE", { exact: true })).toBeVisible();
        await expect(page.getByText("TEST-NON-AFFECTEE", { exact: true })).toHaveCount(0);
      }
      await page.close();
    }

    expect((await request.get(`${base}/orders/${fixture.orderId}`, { headers: auth("agent") })).status()).toBe(200);
    expect((await request.get(`${base}/orders/${fixture.otherOrderId}`, { headers: auth("agent") })).status()).toBe(404);
    expect((await request.get(`${base}/orders`, { headers: auth("other") })).status()).toBe(404);
    expect((await request.get(`${base}/customers`, { headers: auth("other") })).status()).toBe(404);
    expect((await request.get(`${base}/customers`, { headers: auth("agent") })).status()).toBe(404);
    expect((await request.get(`${base}/customers`, { headers: auth("admin") })).status()).toBe(403);
    expect((await request.get(`${base}/orders`, { headers: auth("admin") })).status()).toBe(403);
    expect((await request.get("/api/admin/companies", { headers: auth("merchant") })).status()).toBe(403);
    expect((await request.post(`${base}/invitations`, {
      headers: { ...auth("merchant"), Origin: "https://external.example.test" },
      data: { role: "AGENT", email: fixture.email },
    })).status()).toBe(403);

    const created = await request.post("/api/companies", { headers: auth("new"), data: { name: "Premier espace de test" } });
    expect(created.status()).toBe(200);
    expect((await request.post("/api/companies", { headers: auth("new"), data: { name: "Deuxième espace de test" } })).status()).toBe(409);
    expect((await request.post("/api/companies", { headers: auth("agent"), data: { name: "Espace agent interdit" } })).status()).toBe(409);

    const invitation = await request.post(`${base}/invitations`, {
      headers: auth("merchant"), data: { role: "AGENT", email: fixture.email },
    });
    expect(invitation.status()).toBe(200);
    expect(await invitation.json()).toEqual({ delivered: true });
    const mailbox = process.env.SELLFLOW_MAILPIT_URL ?? "http://localhost:8025";
    const search = await request.get(`${mailbox}/api/v1/search?query=${encodeURIComponent("to:" + fixture.email)}`);
    expect(search.ok()).toBeTruthy();
    const { messages } = await search.json() as { messages: { ID: string }[] };
    expect(messages).toHaveLength(1);
    const email = await request.get(`${mailbox}/api/v1/message/${messages[0].ID}`);
    const { Text } = await email.json() as { Text: string };
    const token = Text.match(/\/invitation#([A-Za-z0-9_-]{43})/)?.[1];
    expect(token).toBeTruthy();
    const accept = (role: string) => request.post("/api/invitations/accept", { headers: auth(role), data: { token } });
    expect((await accept("other")).status()).toBe(404);
    await context.addCookies([{ name: cookieName, value: fixture.sessions.invitee, url: url.origin }]);
    const invitedPage = await context.newPage();
    await invitedPage.goto(url.origin + "/invitation#" + token);
    await invitedPage.getByRole("button", { name: "Accepter l’invitation" }).click();
    await expect(invitedPage).toHaveURL(url.origin + `/agent/${fixture.companyId}`);
    await invitedPage.close();
    expect((await accept("invitee")).status()).toBe(200);

    const status = (value: string) => request.patch(`/api/admin/companies/${fixture.companyId}`, {
      headers: auth("admin"), data: { status: value },
    });
    expect((await status("SUSPENDED")).status()).toBe(200);
    expect((await request.get(`${base}/orders`, { headers: auth("merchant") })).status()).toBe(404);
    expect((await accept("invitee")).status()).toBe(404);
    expect((await status("ACTIVE")).status()).toBe(200);

    await context.addCookies([{ name: cookieName, value: fixture.sessions.merchant, url: url.origin }]);
    const page = await context.newPage();
    await page.goto(url.origin + `/espace/${fixture.companyId}`);
    await page.locator('summary[aria-label="Profil"]').click();
    await page.getByRole("button", { name: "Se déconnecter" }).click();
    await expect(page).toHaveURL(url.origin + "/connexion");
    expect((await request.get(`${base}/orders`, { headers: auth("merchant") })).status()).toBe(401);
  } finally {
    await context.close();
  }
});
