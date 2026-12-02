import assert from "node:assert/strict";
import { PrismaClient, type Prisma } from "@prisma/client";

const databaseUrl = process.env.DATABASE_URL;
const runtimePassword = process.env.SELLFLOW_APP_PASSWORD;
if (!databaseUrl || !runtimePassword) {
  throw new Error("DATABASE_URL and SELLFLOW_APP_PASSWORD are required");
}
const runtimeUrl = new URL(databaseUrl);
if (!runtimeUrl.pathname.startsWith("/sellflow_test_")) {
  throw new Error("Use a disposable database with a name starting with sellflow_test_");
}
runtimeUrl.username = "sellflow_app";
runtimeUrl.password = runtimePassword;
const app = new PrismaClient({ datasourceUrl: runtimeUrl.toString() });
const admin = new PrismaClient();

const companyId = "demo-boutique-nour";
const otherCompanyId = "demo-atelier-rif";
const orderId = "demo-nour-order-002";
const merchantId = "demo-boutique-nour-merchant";

function inCompany<T>(id: string, fn: (tx: Prisma.TransactionClient) => Promise<T>) {
  return app.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('sellflow.company_id', ${id}, true)`;
    return fn(tx);
  }, { timeout: 15000 });
}

async function verify() {
  assert.equal(await admin.company.count(), 2);
  assert.equal(await admin.order.count(), 6);
  assert.equal(await app.order.count(), 0);
  assert.equal(await inCompany(companyId, (tx) => tx.order.count()), 5);
  assert.equal(await inCompany(otherCompanyId, (tx) => tx.order.count()), 1);
  assert.equal(await app.order.count(), 0);
  assert.equal(await inCompany(companyId, (tx) => tx.order.findUnique({
    where: { id: "demo-rif-order" },
  })), null);

  await assert.rejects(inCompany(companyId, (tx) => tx.customer.create({
    data: { companyId: otherCompanyId, name: "Interdit", phone: "+212600000090" },
  })), /row-level security/);

  const newOrder = {
    companyId, storeId: `${companyId}-store`, customerId: "demo-nour-order-002-customer",
    reference: "TEST-REFER", shippingAddress: "1 rue de test", shippingCity: "Rabat", codAmount: "10.00",
  };
  await assert.rejects(inCompany(companyId, (tx) => tx.order.create({
    data: { ...newOrder, customerId: "demo-rif-customer" },
  })), (error: unknown) => {
    assert.equal((error as { code?: string }).code, "P2003", String(error));
    return true;
  });
  await assert.rejects(inCompany(companyId, (tx) => tx.order.create({
    data: { ...newOrder, externalReference: "CSV-2026-002" },
  })), { code: "P2002" });
  await assert.rejects(inCompany(companyId, (tx) => tx.order.update({
    where: { id: orderId }, data: { paidOutAmount: 0 },
  })), /permission denied/);
  const created = await inCompany(companyId, (tx) => tx.order.create({
    data: { ...newOrder, paidOutAmount: "9.00", codStatus: "PAID_OUT" },
  }));
  assert.equal(created.paidOutAmount.toFixed(2), "0.00");
  assert.equal(created.codStatus, "NOT_COLLECTED");
  await assert.rejects(inCompany(companyId, (tx) => tx.shipment.create({
    data: {
      companyId, storeId: newOrder.storeId, orderId: "demo-nour-order-003",
      carrierId: `${companyId}-carrier`, shippedAt: new Date(), trackingNumber: "TEST-UNCONFIRMED",
    },
  })), /Shipment requires a confirmed order/);

  const jobs = await inCompany(companyId, (tx) => tx.backgroundJob.findMany({
    where: { status: "PENDING" },
  }));
  assert.equal(jobs.length, 1);
  const queued = jobs[0];
  await assert.rejects(inCompany(companyId, (tx) => tx.backgroundJob.create({
    data: {
      companyId, storeId: queued.storeId, orderId: queued.orderId,
      type: queued.type, idempotencyKey: queued.idempotencyKey,
    },
  })), { code: "P2002" });

  const payouts = await Promise.allSettled(["TEST-RACE-A", "TEST-RACE-B"].map((reference) =>
    inCompany(companyId, (tx) => tx.payout.create({
      data: { companyId, orderId, recordedByMembershipId: merchantId, reference, amount: "60.00", paidAt: new Date() },
    })),
  ));
  assert.equal(payouts.filter((result) => result.status === "fulfilled").length, 1);
  const rejected = payouts.find((result) => result.status === "rejected");
  assert.match(String(rejected?.reason), /exceeds the available COD balance/);

  const partiallyPaid = await inCompany(companyId, (tx) => tx.order.findUniqueOrThrow({ where: { id: orderId } }));
  assert.equal(partiallyPaid.paidOutAmount.toFixed(2), "160.00");
  assert.equal(partiallyPaid.collectedAmount?.minus(partiallyPaid.paidOutAmount).toFixed(2), "19.90");
  assert.equal(partiallyPaid.codStatus, "PARTIALLY_PAID_OUT");
  await inCompany(companyId, (tx) => tx.payout.create({
    data: { companyId, orderId, recordedByMembershipId: merchantId, reference: "TEST-CLOSE", amount: "19.90", paidAt: new Date() },
  }));
  assert.equal((await admin.order.findUniqueOrThrow({ where: { id: orderId } })).codStatus, "PAID_OUT");

  await admin.company.update({
    where: { id: companyId }, data: { status: "SUSPENDED", suspendedAt: new Date() },
  });
  assert.equal(await inCompany(companyId, (tx) => tx.order.count()), 0);
  assert.equal(await inCompany(companyId, (tx) => tx.backgroundJob.count()), 0);
  assert.equal(await inCompany(otherCompanyId, (tx) => tx.order.count()), 1);
  console.log("PostgreSQL: tenant isolation, foreign keys, replay protection, shipment and concurrent COD checks passed.");
}

verify().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await Promise.all([app.$disconnect(), admin.$disconnect()]);
});
