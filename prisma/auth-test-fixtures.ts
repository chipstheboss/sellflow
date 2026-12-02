import { PrismaClient } from "@prisma/client";
import { randomBytes, randomUUID } from "node:crypto";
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
    await tx.importRow.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.importBatch.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.orderHistory.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.orderItem.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.messageTemplate.deleteMany({ where: { companyId: { in: testCompanies } } });
    await tx.carrier.deleteMany({ where: { companyId: { in: testCompanies } } });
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
(action ? (mode === "verify-store" ? verifyDisabledStore(action) : mode === "prepare-orders" ? prepareOrders(action) : cleanup(action)) : setup()).catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
