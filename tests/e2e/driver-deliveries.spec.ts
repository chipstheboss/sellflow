import { expect, test } from "@playwright/test";

const encoded = process.env.SELLFLOW_DRIVER_TEST_FIXTURES;
const fixture = encoded ? JSON.parse(encoded) as {
  run: string; companyId: string; otherCompanyId: string; email: string; sessions: Record<string, string>;
} : null;

test("merchant assigns a parcel and only its active driver can update delivery", async ({ browser, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable delivery fixtures and Mailpit.");
  if (!fixture || !baseURL) return;
  test.setTimeout(55000);
  const origin = new URL(baseURL).origin;
  const sessionName = new URL(baseURL).protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const auth = (role: string) => ({ Origin: origin, Cookie: `${sessionName}=${fixture.sessions[role]}` });
  const company = `/api/companies/${fixture.companyId}`;
  const merchantHome = `/espace/${fixture.companyId}`;
  const driverHome = `/livreur/${fixture.companyId}`;
  const secondDriver = `${fixture.run}-m-agent`;
  const actorPage = async (role: string) => {
    const context = await browser.newContext({ baseURL: origin, viewport: { width: 390, height: 844 } });
    await context.addCookies([{ name: sessionName, value: fixture.sessions[role], url: origin }]);
    return context.newPage();
  };

  const merchant = await actorPage("merchant");
  await merchant.goto(merchantHome + "/gestion");
  await merchant.getByLabel("Adresse e-mail du destinataire").fill(fixture.email);
  await merchant.locator("#invite-role").selectOption("DRIVER");
  await merchant.getByRole("button", { name: "Envoyer l’invitation" }).click();
  await expect(merchant.getByText(fixture.email, { exact: true })).toBeVisible();

  const mailbox = process.env.SELLFLOW_MAILPIT_URL ?? "http://localhost:8025";
  const messages = await (await request.get(`${mailbox}/api/v1/search?query=${encodeURIComponent("to:" + fixture.email)}`)).json();
  expect(messages.messages).toHaveLength(1);
  const mail = await (await request.get(`${mailbox}/api/v1/message/${messages.messages[0].ID}`)).json();
  const token = mail.Text.match(/\/invitation#([A-Za-z0-9_-]{43})/)?.[1];
  expect(token).toBeTruthy();
  const first = await actorPage("invitee");
  await first.goto(origin + "/invitation#" + token);
  await first.getByRole("button", { name: "Accepter l’invitation" }).click();
  await expect(first).toHaveURL(origin + driverHome);
  await expect(first.getByRole("heading", { name: "Mes livraisons" })).toBeVisible();
  await expect(first.getByText("Aucun colis ne vous a été affecté.")).toBeVisible();
  await first.goto("/accueil");
  await expect(first).toHaveURL(origin + driverHome);
  expect((await request.get(`${company}/settings`, { headers: auth("invitee") })).status()).toBe(404);
  expect((await request.get(`${company}/finance`, { headers: auth("invitee") })).status()).toBe(404);

  const saveMember = (id: string, data: object) => request.patch(`${company}/members/${id}`, { headers: auth("merchant"), data });
  expect((await saveMember(secondDriver, { role: "DRIVER" })).status()).toBe(200);
  const second = await actorPage("agent");
  await second.goto(driverHome);
  await expect(second.getByText("Aucun colis ne vous a été affecté.")).toBeVisible();
  const stores = `${company}/stores/${fixture.run}-store`;
  const carrier = await request.post(stores + "/carriers", {
    headers: auth("merchant"), data: { name: "Livraison interne" },
  });
  expect(carrier.status()).toBe(200);
  const { id: carrierId } = await carrier.json();

  async function createParcel(trackingNumber: string, reference: string) {
    const created = await request.post(company + "/orders", {
      headers: auth("merchant"), data: {
        storeId: `${fixture!.run}-store`, name: "Client Recette", phone: "+212600123456", address: "10 rue de Recette",
        city: "Rabat", externalReference: reference, codAmount: "249.00",
        items: [{ label: "Article recette", quantity: 1, unitPrice: "249.00" }],
      },
    });
    expect(created.status()).toBe(200);
    const { id } = await created.json();
    const order = `${company}/orders/${id}`;
    expect((await request.post(order + "/decision", {
      headers: auth("merchant"), data: { status: "CONFIRMED", note: "Commande confirmée." },
    })).status()).toBe(200);
    expect((await request.post(order + "/shipment", {
      headers: auth("merchant"), data: { carrierId, trackingNumber, shippedOn: "2026-01-01" },
    })).status()).toBe(200);
    return { id, order, driver: order + "/shipment/driver" };
  }

  const parcel = await createParcel("LIVREUR-001", "LIVREUR-TEST-1");
  const hidden = await createParcel("LIVREUR-002", "LIVREUR-TEST-2");
  const get = (role: string, path: string) => request.get(path, { headers: auth(role) });
  const assign = (role: string, driverMembershipId: string) =>
    request.put(parcel.driver, { headers: auth(role), data: { driverMembershipId } });
  const advance = (role: string, status: string, expectedStatus: string, path = parcel.driver) =>
    request.patch(path, { headers: auth(role), data: { status, expectedStatus } });

  const team = await (await get("merchant", company + "/settings")).json();
  const driverId = team.members.find((member: { email: string }) => member.email === fixture.email)?.id;
  expect(driverId).toBeTruthy();
  expect((await assign("merchant", `${fixture.run}-m-other`)).status()).toBe(400);
  expect((await assign("invitee", driverId)).status()).toBe(404);
  expect((await advance("invitee", "DELIVERED", "SHIPPED")).status()).toBe(404);

  await merchant.goto(`${merchantHome}/commandes/${parcel.id}`);
  await merchant.getByRole("combobox", { name: "Livreur", exact: true }).selectOption(driverId);
  await merchant.getByRole("button", { name: "Enregistrer l’affectation du livreur" }).click();
  await expect(merchant.getByRole("status").filter({ hasText: "Livreur affecté." })).toBeVisible();
  await first.getByRole("button", { name: "Actualiser les livraisons" }).click();
  await expect(first.getByText("Un colis vous a été affecté")).toBeVisible();
  await first.getByRole("button", { name: "Vu", exact: true }).click();
  await first.reload();
  await expect(first.getByText("Un colis vous a été affecté")).toHaveCount(0);
  await expect(first.getByRole("button", { name: /Imprimer le bon/ })).toHaveCount(0);
  await merchant.evaluate(() => {
    window.print = () => {
      const slip = document.querySelector(".delivery-slip");
      document.body.dataset.slip = slip?.textContent ?? "";
    };
  });
  await merchant.emulateMedia({ media: "print" });
  await merchant.getByRole("button", { name: /Imprimer le bon/ }).click();
  await expect(merchant.locator("body")).toHaveAttribute("data-slip", /LIVREUR-001.*10 rue de Recette/);
  await expect(merchant.locator(".delivery-slip")).toBeVisible();
  await expect(merchant.locator(".delivery-slip")).toContainText("249.00 MAD");
  await expect(merchant.locator(".delivery-slip")).not.toContainText("LIVREUR-002");
  const pdf = await merchant.pdf({ format: "A4" });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  await merchant.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await merchant.emulateMedia({ media: "screen" });
  await expect(merchant.locator(".delivery-slip")).toHaveCount(0);
  await expect(first.getByText("Suivi LIVREUR-001")).toBeVisible();
  await expect(first.getByText("Suivi LIVREUR-002")).toHaveCount(0);
  await expect(first.getByText("10 rue de Recette, Rabat")).toBeVisible();
  await second.reload();
  await expect(second.getByText("Aucun colis ne vous a été affecté.")).toBeVisible();
  expect((await advance("agent", "DELIVERED", "SHIPPED")).status()).toBe(404);
  expect((await advance("invitee", "DELIVERED", "SHIPPED", hidden.driver)).status()).toBe(404);
  expect((await get("invitee", parcel.order)).status()).toBe(404);
  expect((await advance("invitee", "DELIVERED", "SHIPPED", parcel.order + "/shipment")).status()).toBe(404);
  expect((await get("invitee", `/livreur/${fixture.otherCompanyId}`)).status()).toBe(404);

  await first.getByRole("combobox", { name: "Nouveau statut" }).selectOption("FAILED");
  await expect(first.getByLabel("Motif de l’échec")).toBeVisible();
  expect((await advance("invitee", "FAILED", "SHIPPED")).status()).toBe(400);
  await first.getByLabel("Motif de l’échec").fill("Client injoignable.");
  await first.getByRole("button", { name: "Enregistrer le statut" }).click();
  await expect(first.getByText("Échec", { exact: true })).toBeVisible();
  expect((await advance("invitee", "IN_TRANSIT", "SHIPPED")).status()).toBe(409);

  expect((await assign("merchant", secondDriver)).status()).toBe(200);
  expect((await advance("invitee", "IN_TRANSIT", "FAILED")).status()).toBe(404);
  await first.reload();
  await expect(first.getByText("Aucun colis ne vous a été affecté.")).toBeVisible();
  expect((await saveMember(secondDriver, { active: false })).status()).toBe(200);
  expect((await advance("agent", "IN_TRANSIT", "FAILED")).status()).toBe(404);
  expect((await saveMember(secondDriver, { active: true })).status()).toBe(200);

  await second.reload();
  await second.getByRole("combobox", { name: "Nouveau statut" }).selectOption("IN_TRANSIT");
  await second.getByRole("button", { name: "Enregistrer le statut" }).click();
  await expect(second.getByText("En transit", { exact: true })).toBeVisible();
  await second.getByRole("combobox", { name: "Nouveau statut" }).selectOption("DELIVERED");
  await second.getByRole("button", { name: "Enregistrer le statut" }).click();
  await expect(second.getByText("Livrée", { exact: true })).toBeVisible();
  await expect(second.getByText("10 rue de Recette, Rabat")).toHaveCount(0);
  expect((await advance("agent", "FAILED", "DELIVERED")).status()).toBe(409);
  const snapshot = (await (await get("merchant", parcel.order)).json()).order;
  expect(snapshot.deliveryStatus).toBe("DELIVERED");
  expect(snapshot.history).toEqual(expect.arrayContaining([
    expect.objectContaining({ event: "DRIVER_ASSIGNED", origin: "MERCHANT" }),
    expect.objectContaining({ nextDelivery: "FAILED", origin: "DRIVER", actorMembershipId: driverId, note: "Client injoignable." }),
    expect.objectContaining({ nextDelivery: "DELIVERED", origin: "DRIVER", actorMembershipId: secondDriver }),
  ]));
});
