import { expect, test } from "@playwright/test";

const raw = process.env.SELLFLOW_OPERATIONS_TEST_FIXTURES;
const fixture = raw ? JSON.parse(raw) as {
  run: string; companyId: string; orderId: string; sessions: Record<string, string>;
} : null;

test("merchants manage private notifications and safe resends; only admins suspend or reactivate", async ({ browser, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable operations fixtures.");
  if (!fixture || !baseURL) return;
  test.setTimeout(65000);
  const { run, companyId, orderId, sessions } = fixture;
  const origin = new URL(baseURL).origin;
  const cookie = new URL(baseURL).protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const role = (name = "merchant") => ({ Origin: origin, Cookie: `${cookie}=${sessions[name]}` });
  const api = `/api/companies/${companyId}`;
  const home = `/espace/${companyId}`;
  const storeId = `${run}-store`;
  const companyName = `Recette opérations ${run}`;
  const journal = `${api}/messages`;
  const center = `${api}/notifications/center`;
  const original = `${run}-uncertain`;
  const admin = `/api/admin/companies/${companyId}`;
  const sendAgain = (id: string, acknowledgeDuplicate = false, actor = "merchant") =>
    request.post(`${journal}/${id}/resend`, { headers: role(actor), data: { acknowledgeDuplicate } });
  const statuses = async (id: string) => (await (await request.get(`${journal}?order=${id}`, { headers: role() })).json()).messages as {
    id: string; status: string; channel: string; errorCode: string | null;
  }[];
  const readCenter = async (actor = "merchant") => (await (await request.get(center, { headers: role(actor) })).json()) as {
    unread: number; items: { id: string; type: string; readAt: string | null; order: { id: string } }[];
  };

  for (const endpoint of [journal, center, "/api/admin/overview"]) expect((await request.get(endpoint)).status()).toBe(401);
  for (const actor of ["agent", "other", "admin"]) {
    const denied = actor === "admin" ? 403 : 404;
    expect((await request.get(journal, { headers: role(actor) })).status()).toBe(denied);
    expect((await request.get(center, { headers: role(actor) })).status()).toBe(denied);
    expect((await request.patch(center, { headers: role(actor), data: { all: true } })).status()).toBe(denied);
    expect((await sendAgain(original, true, actor)).status()).toBe(denied);
  }
  for (const actor of ["merchant", "agent", "other"]) {
    expect((await request.get("/api/admin/overview", { headers: role(actor) })).status()).toBe(403);
    expect((await request.patch(admin, { headers: role(actor), data: { status: "SUSPENDED" } })).status()).toBe(403);
  }
  expect((await request.get(`${api}/orders`, { headers: role("admin") })).status()).toBe(403);
  expect((await request.get(`${api}/customers`, { headers: role("admin") })).status()).toBe(403);

  const badLog = await request.get(`${journal}?channel=FAX`, { headers: role() });
  expect(badLog.status()).toBe(400);
  const masked = await request.get(`${journal}?status=UNCERTAIN&channel=EMAIL&store=${storeId}`, { headers: role() });
  const maskedText = await masked.text();
  expect(maskedText).not.toMatch(/private@example|212600000091|confidential@example|private\.example|SECRET/);
  expect(JSON.parse(maskedText).messages[0]).toMatchObject({ id: original, recipientMasked: "Masqué", errorCode: "UNCLASSIFIED" });
  expect((await sendAgain(original)).status()).toBe(409);

  const shop = await request.patch(`${api}/stores/${storeId}`, { headers: role(), data: {
    name: "Boutique fictive", city: "Rabat", address: "Adresse de test", contactPhone: "+212600000090",
    contactEmail: "store@example.test", confirmationChannels: ["EMAIL"],
  } });
  expect(shop.ok()).toBe(true);
  const seeded = await Promise.all([sendAgain(original, true), sendAgain(original, true)]);
  expect(seeded.map((response) => response.status())).toEqual([200, 200]);
  const [first, second] = await Promise.all(seeded.map((response) => response.json()));
  expect(first.id).toBe(second.id);
  await expect.poll(async () => (await statuses(orderId)).filter((message) => message.status === "SENT").length).toBe(1);
  const recorded = await statuses(orderId);
  expect(recorded).toHaveLength(2);
  expect(recorded.find((message) => message.id === original)?.status).toBe("UNCERTAIN");

  const body = { storeId, name: "Client journal", phone: "+212600123456", city: "Rabat", address: "42 rue de Recette",
    codAmount: "50.00", items: [{ label: "Article de recette", quantity: 1, unitPrice: "50.00" }] };
  const created = await request.post(`${api}/orders`, { headers: role(), data: body });
  expect(created.ok()).toBe(true);
  const purchase = await created.json() as { id: string; reference: string };
  expect((await request.post(`${api}/orders/${purchase.id}/confirmation`, { headers: role(), data: {} })).ok()).toBe(true);
  await expect.poll(async () => (await statuses(purchase.id)).map((message) => `${message.channel}:${message.status}`).sort())
    .toEqual(["EMAIL:FAILED"]);
  await expect.poll(async () => (await readCenter()).unread).toBe(1);
  const notification = (await readCenter()).items[0];
  expect(notification).toMatchObject({ type: "MESSAGE_FAILED", order: { id: purchase.id }, readAt: null });
  const colleague = await readCenter("invitee");
  expect(colleague.unread).toBe(1);
  expect(colleague.items[0].id).not.toBe(notification.id);
  expect((await request.patch(center, { headers: role("invitee"), data: { id: notification.id } })).status()).toBe(404);

  const failed = (await statuses(purchase.id)).find((message) => message.status === "FAILED")!;
  const missingEmail = await sendAgain(failed.id, true);
  expect(missingEmail.status()).toBe(409);
  expect(await missingEmail.text()).toContain("Corrigez l’adresse");
  expect((await request.patch(`${api}/orders/${purchase.id}`, {
    headers: role(), data: { ...body, email: "journal-client@example.test" },
  })).ok()).toBe(true);

  const context = await browser.newContext({ viewport: { width: 420, height: 844 } });
  const platform = await browser.newContext();
  try {
    await context.addCookies([{ name: cookie, value: sessions.merchant, url: origin }]);
    const page = await context.newPage();
    await page.goto(`${origin}${home}/notifications`);
    await expect(page.getByRole("heading", { name: "1 non lue" })).toBeVisible();
    await page.getByRole("button", { name: "Marquer comme lue" }).click();
    await expect(page.getByRole("heading", { name: "0 non lues" })).toBeVisible();
    expect((await readCenter("invitee")).unread).toBe(1);
    await page.getByRole("link", { name: purchase.reference }).click();
    await expect(page.getByRole("heading", { name: "Journal des messages" })).toBeVisible();
    const emailRow = page.getByRole("row").filter({ hasText: "Destinataire absent ou invalide" });
    await expect(emailRow).toBeVisible();
    await emailRow.getByRole("button", { name: "Renvoyer le message" }).click();
    const confirmation = page.getByRole("dialog");
    await expect(confirmation).toContainText("doublon");
    await confirmation.getByRole("button", { name: "Confirmer", exact: true }).click();
    await expect.poll(async () => (await statuses(purchase.id)).filter((message) => message.channel === "EMAIL" && message.status === "SENT").length)
      .toBe(1);
    const delivered = (await statuses(purchase.id)).find((message) => message.channel === "EMAIL" && message.status === "SENT")!;
    expect((await sendAgain(delivered.id, true)).status()).toBe(409);
    expect(await (await request.get(`${journal}?order=${purchase.id}`, { headers: role() })).text()).not.toContain("journal-client@example.test");

    await platform.addCookies([{ name: cookie, value: sessions.admin, url: origin }]);
    const adminPage = await platform.newPage();
    await adminPage.goto(`${origin}/administration?q=${encodeURIComponent(companyName)}`);
    await expect(adminPage.getByRole("heading", { name: "Espaces inscrits" })).toBeVisible();
    const row = adminPage.getByRole("row").filter({ hasText: companyName });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Suspendre" }).click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Confirmer", exact: true }).click();
    await expect(row.getByRole("button", { name: "Réactiver" })).toBeVisible();
    for (const endpoint of [journal, center, `${api}/orders`]) expect((await request.get(endpoint, { headers: role() })).status()).toBe(404);
    expect((await request.post(`${api}/orders`, { headers: role(), data: body })).status()).toBe(404);
    const overview = await (await request.get(`/api/admin/overview?status=SUSPENDED&q=${encodeURIComponent(companyName)}`, { headers: role("admin") })).json();
    expect(overview.hits).toBe(1);
    expect(overview.suspended).toBeGreaterThanOrEqual(1);
    expect(overview.companies).toEqual([{ id: companyId, name: companyName, status: "SUSPENDED", storefrontApproval: "APPROVED", createdAt: expect.any(String) }]);
    await row.getByRole("button", { name: "Réactiver" }).click();
    await adminPage.getByRole("dialog").getByRole("button", { name: "Confirmer", exact: true }).click();
    await expect(row.getByRole("button", { name: "Suspendre" })).toBeVisible();
    expect((await request.get(journal, { headers: role() })).ok()).toBe(true);
    const readAll = await request.patch(center, { headers: role("invitee"), data: { all: true } });
    expect(await readAll.json()).toEqual({ updated: 1 });
    expect((await readCenter("invitee")).unread).toBe(0);
  } finally {
    await context.close();
    await platform.close();
  }
});
