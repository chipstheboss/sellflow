import { PrismaClient } from "@prisma/client";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const db = new PrismaClient();

async function setup() {
  const run = `auth-test-${randomUUID()}`;
  const companyId = `${run}-company`;
  const otherCompanyId = `${run}-other`;
  const storeId = `${run}-store`;
  const orderId = `${run}-assigned`;
  const otherOrderId = `${run}-unassigned`;
  const emails = Object.fromEntries(["merchant", "agent", "admin", "new", "invitee", "other"].map((role) =>
    [role, `${role}@${run}.example.test`],
  ));
  const sessions: Record<string, string> = {};

  await db.$transaction(async (tx) => {
    for (const [role, email] of Object.entries(emails)) {
      const userId = `${run}-${role}`;
      const sessionToken = randomBytes(32).toString("base64url");
      sessions[role] = sessionToken;
      await tx.user.create({ data: {
        id: userId, name: `SellFlow auth test ${role}`, email,
        emailVerified: new Date(), isPlatformAdmin: role === "admin",
        sessions: { create: { sessionToken, expires: new Date(Date.now() + 15 * 60000) } },
      } });
    }

    await tx.company.createMany({ data: [
      { id: companyId, slug: companyId, name: "Boutique test accès" },
      { id: otherCompanyId, slug: otherCompanyId, name: "Autre boutique test accès" },
    ] });
    await tx.membership.createMany({ data: [
      { id: `${run}-m-merchant`, companyId, userId: `${run}-merchant`, role: "MERCHANT" },
      { id: `${run}-m-agent`, companyId, userId: `${run}-agent`, role: "AGENT" },
      { id: `${run}-m-admin`, companyId, userId: `${run}-admin`, role: "MERCHANT" },
      { id: `${run}-m-other`, companyId: otherCompanyId, userId: `${run}-other`, role: "MERCHANT" },
    ] });
    await tx.store.create({ data: {
      id: storeId, companyId, name: "Boutique fictive", city: "Rabat", address: "Adresse de test",
      contactPhone: "+212600000090", contactEmail: emails.merchant,
    } });
    await tx.customer.create({ data: { id: `${run}-customer`, companyId, name: "Client fictif", phone: "+212600000091" } });
    await tx.order.createMany({ data: [
      { id: orderId, reference: "TEST-AFFECTEE", assignedToMembershipId: `${run}-m-agent` },
      { id: otherOrderId, reference: "TEST-NON-AFFECTEE" },
    ].map((order) => ({
      ...order, companyId, storeId, customerId: `${run}-customer`, shippingAddress: "Adresse de test",
      shippingCity: "Rabat", codAmount: "25.00",
    })) });
  });

  console.log(JSON.stringify({ run, companyId, otherCompanyId, orderId, otherOrderId, email: emails.invitee, sessions }));
}

async function cleanup(run: string) {
  if (!/^auth-test-[a-f\d-]{36}$/.test(run)) throw new Error("Invalid fixture ID");
  const testCompanies = [`${run}-company`, `${run}-other`];
  await db.$transaction(async (tx) => {
    const users = await tx.user.findMany({ where: { id: { startsWith: `${run}-` } }, select: { id: true } });
    const memberships = await tx.membership.findMany({
      where: { userId: { in: users.map((user) => user.id) } }, select: { companyId: true },
    });
    await tx.invitation.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.confirmationToken.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.messageLog.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.backgroundJob.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.notification.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.automationExecution.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.automationRule.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.shipment.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.importRow.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.importBatch.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.orderHistory.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.orderItem.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.messageTemplate.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.carrier.deleteMany({ where: { companyId: { in: testCompanies } } });
    // Remove only disposable payouts with the local database owner's session.
    await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
    await tx.payout.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.$executeRaw`SET LOCAL session_replication_role = origin`;
    await tx.order.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.customer.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.store.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.membership.deleteMany({ where: { userId: { in: users.map((user) => user.id) } } });
    await tx.company.deleteMany({ where: { id: { in: [...testCompanies, ...memberships.map((row) => row.companyId)] } } });
    await tx.user.deleteMany({ where: { id: { in: users.map((user) => user.id) } } });
  });
}

async function verifyDisabledStore(run: string) {
  if (!/^auth-test-[a-f\d-]{36}$/.test(run)) throw new Error("Invalid fixture ID");
  const companyId = `${run}-company`;
  const storeId = `${run}-store`;
  assert.equal((await db.store.findUniqueOrThrow({ where: { id: storeId } })).active, false);
  assert.equal(await db.order.count({ where: { companyId, storeId } }), 2);
  await assert.rejects(db.$transaction(async (tx) => {
    await tx.order.create({ data: {
      companyId, storeId, customerId: `${run}-customer`, reference: "TEST-DISABLED",
      shippingAddress: "Adresse de test", shippingCity: "Rabat", codAmount: "25.00",
    } });
    throw new Error("Unexpected order creation for a disabled store");
  }), /A new order requires an active store/);
  console.log("Disabled store retains its two orders and rejects new orders.");
}

const action = process.argv[2];
async function prepareOrders(run: string) {
  if (!/^auth-test-[a-f\d-]{36}$/.test(run)) throw new Error("Invalid fixture ID");
  const companyId = `${run}-company`;
  const storeId = `${run}-store`;
  await db.order.update({
    where: { id: `${run}-unassigned` },
    data: { confirmationStatus: "CONFIRMED", deliveryStatus: "SHIPPED" },
  });
  await db.order.createMany({ data: Array.from({ length: 22 }, (_, index) => ({
    companyId, storeId, customerId: `${run}-customer`,
    reference: `PAGE-${String(index + 1).padStart(2, "0")}`,
    shippingAddress: "Adresse de test", shippingCity: "Rabat", codAmount: String(index + 1),
  })) });
}

const mode = process.argv[3];
async function prepareConfirmation(run: string) {
  if (!/^auth-test-[a-f\d-]{36}$/.test(run)) throw new Error("Invalid fixture ID");
  const raw = createHash("sha256").update(run + ":expired").digest("base64url");
  await db.confirmationToken.create({
    data: {
      companyId: `${run}-company`, orderId: `${run}-assigned`,
      tokenHash: createHash("sha256").update(raw).digest("hex"),
      createdAt: new Date(Date.now() - 7200_000), expiresAt: new Date(Date.now() - 3600_000),
    },
  });
}

async function verifyConfirmation(run: string) {
  if (!/^auth-test-[a-f\d-]{36}$/.test(run)) throw new Error("Invalid fixture ID");
  const orders = await db.order.findMany({
    where: { companyId: `${run}-company`, externalReference: { in: ["email-confirm", "sms-cancel"] } },
    include: { confirmationTokens: true, messages: true, jobs: true },
  });
  assert.equal(orders.length, 2);
  for (const order of orders) {
    assert.equal(order.confirmationTokens.length, 2);
    assert.equal(order.confirmationTokens.filter((token) => token.consumedAt).length, 1);
    for (const token of order.confirmationTokens) {
      assert.match(token.tokenHash, /^[a-f0-9]{64}$/);
      assert.equal(+token.expiresAt - +token.createdAt, 72 * 3600_000);
    }
    assert.equal(order.messages.length, 2);
    assert.equal(order.jobs.length, 1);
    assert.doesNotMatch(JSON.stringify([order.messages, order.jobs]), /\/confirmation#/);
  }
  console.log("Confirmed: SHA-256 only, 72-hour TTL, one consumed token per order and no links in logs or jobs.");
}

(action ? (mode === "verify-store" ? verifyDisabledStore(action) : mode === "prepare-orders" ? prepareOrders(action)
  : mode === "prepare-confirmation" ? prepareConfirmation(action) : mode === "verify-confirmation" ? verifyConfirmation(action)
  : cleanup(action)) : setup()).catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
