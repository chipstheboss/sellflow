import { PrismaClient, type ConfirmationStatus, type DeliveryStatus } from "@prisma/client";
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
      { id: companyId, slug: companyId, name: "Boutique test accès", storefrontApproval: "APPROVED" },
      { id: otherCompanyId, slug: otherCompanyId, name: "Autre boutique test accès", storefrontApproval: "APPROVED" },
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
    await tx.storeProduct.deleteMany({ where: { companyId: { in: testCompanies } } });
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

async function prepareDashboard(run: string) {
  if (!/^auth-test-[a-f\d-]{36}$/.test(run)) throw new Error("Invalid fixture ID");
  const companyId = `${run}-company`;
  const storeId = `${run}-store`;
  const secondStore = `${run}-store-2`;
  const agent = `${run}-m-agent`;
  const merchant = `${run}-m-merchant`;
  await db.$transaction(async (tx) => {
    await tx.order.deleteMany({ where: { companyId } });
    await tx.store.create({ data: {
      id: secondStore, companyId, name: "Boutique analyse", city: "Casablanca", address: "14 rue de Recette",
      contactPhone: "+212600000096", contactEmail: "bi@example.test",
    } });
    for (const id of [storeId, secondStore]) {
      await tx.carrier.create({ data: { companyId, storeId: id, id: `${id}-carrier`, name: "Atlas" } });
    }
    const records: {
      key: string; date: string; status: ConfirmationStatus; delivery?: DeliveryStatus;
      city: string; amount: string; collected?: string; paid?: string; shop?: string; assigned?: boolean;
    }[] = [
      { key: "A", date: "2025-12-31T23:05:00Z", status: "CONFIRMED", delivery: "DELIVERED", city: "Rabat", amount: "249", collected: "249", paid: "100", assigned: true },
      { key: "B", date: "2026-01-01T10:00:00Z", status: "CONFIRMED", delivery: "IN_TRANSIT", city: "rabat", amount: "120" },
      { key: "C", date: "2026-01-02T08:00:00Z", status: "CANCELLED", city: "Casablanca", amount: "80", assigned: true },
      { key: "D", date: "2026-01-02T09:00:00Z", status: "NO_ANSWER", city: "Casablanca", amount: "70", assigned: true },
      { key: "E", date: "2026-01-02T10:00:00Z", status: "CONFIRMED", delivery: "RETURNED", city: "Casablanca", amount: "200", shop: secondStore },
      { key: "F", date: "2026-01-02T22:59:00Z", status: "PENDING", city: "Casablanca", amount: "60", shop: secondStore },
      { key: "OLD", date: "2025-12-31T22:55:00Z", status: "CONFIRMED", delivery: "DELIVERED", city: "Rabat", amount: "999", collected: "999", paid: "900", assigned: true },
      { key: "LATE", date: "2026-01-02T23:00:00Z", status: "PENDING", city: "Rabat", amount: "300" },
    ];
    const eventDate = new Date("2026-01-02T15:00:00Z");
    for (const entry of records) {
      const shop = entry.shop ?? storeId;
      const orderId = `${run}-bi-${entry.key}`;
      await tx.order.create({ data: {
        id: orderId, companyId, storeId: shop, reference: `BI-${entry.key}`,
        assignedToMembershipId: entry.assigned ? agent : null,
        customerId: `${run}-customer`, shippingCity: entry.city, shippingAddress: "10 rue de Recette",
        createdAt: new Date(entry.date), codAmount: entry.amount, confirmationStatus: entry.status,
        items: { create: { label: "Article fictif", quantity: 1, unitPrice: entry.amount } },
      } });
      if (entry.delivery) {
        await tx.shipment.create({ data: {
          companyId, storeId: shop, orderId, carrierId: `${shop}-carrier`, trackingNumber: `BI-${entry.key}`, shippedAt: eventDate,
        } });
        await tx.order.update({ where: { id: orderId }, data: {
          deliveryStatus: entry.delivery, collectedAmount: entry.collected, collectedAt: entry.collected ? eventDate : undefined,
        } });
        await tx.orderHistory.create({ data: {
          companyId, orderId, origin: "SYSTEM", event: "DELIVERY_CHANGED", idempotencyKey: "bi-test-delivery",
          nextDelivery: entry.delivery, createdAt: eventDate,
        } });
      }
      if (entry.paid) await tx.payout.create({ data: {
        companyId, orderId, recordedByMembershipId: merchant, reference: `BI-PAYOUT-${entry.key}`,
        amount: entry.paid, paidAt: eventDate,
      } });
    }
  });
}

async function prepareOperations(run: string) {
  if (!/^auth-test-[a-f\d-]{36}$/.test(run)) throw new Error("Invalid fixture ID");
  const companyId = `${run}-company`;
  await db.$transaction(async (tx) => {
    await tx.company.update({ where: { id: companyId }, data: { name: `Recette opérations ${run}` } });
    await tx.customer.update({ where: { id: `${run}-customer` }, data: { email: `journal@${run}.example.test` } });
    await tx.membership.create({ data: { companyId, id: `${run}-ops-member`, userId: `${run}-invitee`, role: "MERCHANT" } });
    await tx.messageLog.create({ data: {
      id: `${run}-uncertain`, companyId, storeId: `${run}-store`, orderId: `${run}-assigned`, kind: "CONFIRMATION",
      channel: "EMAIL", status: "UNCERTAIN", recipientMasked: "private@example.test", providerReference: "https://private.example.test/token#SECRET",
      errorCode: "Private error for confidential@example.test", idempotencyKey: `confirmation:${run}-assigned:EMAIL`,
    } });
  });
}

(action ? (mode === "verify-store" ? verifyDisabledStore(action) : mode === "prepare-orders" ? prepareOrders(action)
  : mode === "prepare-operations" ? prepareOperations(action)
  : mode === "prepare-dashboard" ? prepareDashboard(action)
  : mode === "prepare-confirmation" ? prepareConfirmation(action) : mode === "verify-confirmation" ? verifyConfirmation(action)
  : cleanup(action)) : setup()).catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
