import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { rules } from "../../lib/automation/config";

const raw = process.env.SELLFLOW_AUTOMATION_TEST_FIXTURES;
const fixture = raw ? JSON.parse(raw) as { run: string; companyId: string; sessions: Record<string, string> } : null;

test("store automations send, remind, assign, close, notify and thank once", async ({ request, baseURL, browser }) => {
  test.skip(!fixture || !baseURL, "Requires disposable automation fixtures.");
  if (!fixture || !baseURL) return;
  test.setTimeout(90000);
  const { run, companyId, sessions } = fixture;
  const origin = new URL(baseURL).origin;
  const cookie = new URL(baseURL).protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const auth = (role = "merchant") => ({ Origin: origin, Cookie: `${cookie}=${sessions[role]}` });
  const storeId = `${run}-store`;
  const root = `/api/companies/${companyId}`;
  const settings = `${root}/stores/${storeId}/automations`;
  const member = `${root}/members/${run}-m-agent`;
  const orders = `${root}/orders`;

  expect((await request.get(settings, { headers: auth("other") })).status()).toBe(404);
  expect((await request.get(settings, { headers: auth("agent") })).status()).toBe(404);
  expect((await request.patch(`${root}/stores/${storeId}`, {
    headers: auth(), data: { name: "Automatisation", city: "Rabat", address: "15 rue Exemple",
      contactEmail: "store@example.test", contactPhone: "+212600123000", confirmationChannels: ["SMS", "EMAIL"] },
  })).ok()).toBe(true);

  function configs(delay: number) {
    return Object.fromEntries(rules.map((rule) => [rule.key, {
      active: true, delayMinutes: ["reminder", "assignment"].includes(rule.key) ? delay : 0, channel: rule.message ? "SMS" : null,
    }]));
  }
  async function configure(delay: number) {
    expect((await request.put(settings, { headers: auth(), data: configs(delay) })).status()).toBe(200);
  }
  async function create(reference: string) {
    const response = await request.post(orders, {
      headers: auth(), data: { storeId, name: "Client Automatisation", phone: "+212600123400", city: "Rabat",
        address: "12 rue Exemple", codAmount: "18.00", externalReference: reference,
        items: [{ label: "Article de test", quantity: 1, unitPrice: "18.00" }] },
    });
    expect(response.status()).toBe(200);
    return (await response.json()).id as string;
  }
  async function state(id: string) {
    return (await (await request.get(`${orders}/${id}`, { headers: auth() })).json()).order;
  }
  async function log(id: string) {
    return (await (await request.get(`${orders}/${id}/confirmation`, { headers: auth() })).json()).messages as { kind: string; status: string }[];
  }
  async function tasks(id: string) {
    const data = await (await request.get(settings, { headers: auth() })).json();
    return data.jobs.filter((job: { order: { id: string } }) => job.order?.id === id) as {
      status: string; type: string; attempts: number; lastErrorCode: string;
    }[];
  }
  async function decision(id: string, status: string, role = "merchant") {
    expect((await request.post(`${orders}/${id}/decision`, { headers: auth(role),
      data: { status, note: "Décision téléphonique de recette." } })).status()).toBe(200);
  }

  await configure(0);
  const noAnswer = await create("AUT-NO-ANSWER");
  await expect.poll(async () => (await state(noAnswer)).assignedToMembershipId, { timeout: 20000 }).toBe(`${run}-m-agent`);
  await expect.poll(async () => (await log(noAnswer)).filter((message) => message.status === "SENT").map(({ kind }) => kind), {
    timeout: 20000,
  }).toEqual(["CONFIRMATION", "REMINDER"]);
  const attempts = await Promise.all(Array.from({ length: 3 }, () =>
    request.post(`${orders}/${noAnswer}/confirmation`, { headers: auth(), data: {} })));
  expect(new Set(await Promise.all(attempts.map(async (response) => (await response.json()).id))).size).toBe(1);
  await decision(noAnswer, "NO_ANSWER", "agent");
  expect((await state(noAnswer)).confirmationStatus).toBe("NO_ANSWER");
  expect((await log(noAnswer)).filter(({ kind }) => kind === "REMINDER")).toHaveLength(1);

  await configure(1);
  const cancelled = await create("AUT-CANCELLED");
  await expect.poll(async () => (await state(cancelled)).confirmationStatus).toBe("PENDING");
  await decision(cancelled, "CANCELLED");
  expect((await tasks(cancelled)).filter((job) => ["REMIND_CUSTOMER", "ASSIGN_AGENT"].includes(job.type))
    .map((job) => job.status)).toEqual(["CANCELLED", "CANCELLED"]);
  const confirmed = await create("AUT-CONFIRMED");
  await expect.poll(async () => (await state(confirmed)).confirmationStatus).toBe("PENDING");
  await decision(confirmed, "CONFIRMED");
  await expect.poll(async () => (await (await request.get(`${orders}?ready=1`, { headers: auth() })).json())
    .orders.map((order: { id: string }) => order.id)).toContain(confirmed);
  await expect.poll(async () => (await (await request.get(`${root}/notifications`, { headers: auth() })).json())
    .map((notification: { type: string }) => notification.type).sort()).toEqual(["ORDER_CANCELLED", "ORDER_CONFIRMED"]);

  const storePage = await browser.newContext();
  try {
    await storePage.addCookies([{ name: cookie, value: sessions.merchant, url: origin }]);
    const page = await storePage.newPage();
    await page.goto(origin + `/espace/${companyId}/boutiques/${storeId}`);
    await expect(page.getByRole("heading", { name: "Automatisations de la boutique" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Exécutions récentes" })).toBeVisible();
  } finally { await storePage.close(); }

  // Feed the existing domain transition with a scoped shipment fixture.
  execFileSync("docker", ["compose", "exec", "-T", "worker", "node", "--import", "tsx", "-e", `
    const { withCompany, prisma } = require("./repositories/database");
    const { transitionDelivery } = require("./services/orders");
    const [companyId, storeId, orderId] = process.argv.slice(1);
    withCompany(companyId, async tx => {
      const carrier = await tx.carrier.create({ data: { companyId, storeId, name: "Transport de recette" } });
      await tx.shipment.create({ data: { companyId, storeId, orderId, carrierId: carrier.id,
        trackingNumber: "AUT-TRACK", shippedAt: new Date() } });
      const actor = { actorMembershipId: null, origin: "SYSTEM", note: "Recette du déclencheur livraison." };
      await transitionDelivery(tx, companyId, orderId, "SHIPPED", actor);
      await transitionDelivery(tx, companyId, orderId, "DELIVERED", actor);
    }).catch(error => { console.error(error.message); process.exitCode = 1; })
      .finally(() => prisma.$disconnect());
  `, companyId, storeId, confirmed], { stdio: "pipe" });
  await expect.poll(async () => (await log(confirmed)).filter(({ kind, status }) => kind === "THANK_YOU" && status === "SENT").length)
    .toBe(1);
  expect((await (await request.get(`${orders}?ready=1`, { headers: auth() })).json()).orders).toHaveLength(0);

  await configure(0);
  expect((await request.patch(member, { headers: auth(), data: { active: false } })).ok()).toBe(true);
  const retry = await create("AUT-RETRY");
  await expect.poll(async () => (await tasks(retry)).some((job) => job.type === "ASSIGN_AGENT" && job.lastErrorCode === "NO_ACTIVE_AGENT"), {
    timeout: 15000,
  }).toBe(true);
  expect((await request.patch(member, { headers: auth(), data: { active: true } })).ok()).toBe(true);
  await expect.poll(async () => (await tasks(retry)).find((job) => job.type === "ASSIGN_AGENT")?.status, { timeout: 20000 }).toBe("COMPLETED");
  expect((await tasks(retry)).find((job) => job.type === "ASSIGN_AGENT")?.attempts).toBeGreaterThan(1);
});
