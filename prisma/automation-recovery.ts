import assert from "node:assert/strict";
import { PrismaClient, type Prisma } from "@prisma/client";

const db = new PrismaClient();
const [run, mode] = process.argv.slice(2);
if (!/^auth-test-[a-f\d-]{36}$/.test(run ?? "")) throw new Error("Disposable fixture ID required.");
const companyId = `${run}-company`;
const storeId = `${run}-store`;

async function fixture(tx: Prisma.TransactionClient, variant: string, delay: number, leased = false) {
  const orderId = `${run}-order-${variant}`;
  await tx.order.create({ data: {
    id: orderId, companyId, storeId, customerId: `${run}-customer`, reference: `RECOVERY-${variant}`,
    shippingAddress: "Adresse de recette", shippingCity: "Rabat", codAmount: "17.00",
  } });
  await tx.backgroundJob.create({ data: {
    id: `${run}-recovery-${variant}`, companyId, storeId, orderId, type: "SEND_MESSAGE",
    idempotencyKey: `order-confirmation:${orderId}`, payload: { purpose: "ORDER_CONFIRMATION", channels: ["SMS"] },
    runAt: new Date(Date.now() + delay), status: leased ? "RUNNING" : "PENDING",
    leaseExpiresAt: leased ? new Date(Date.now() + 10000) : null, attempts: leased ? 1 : 0,
  } });
  return orderId;
}

async function main() {
  if (mode === "prepare") {
    await db.$transaction(async (tx) => {
      await tx.store.update({ where: { id: storeId }, data: { confirmationChannels: ["SMS"] } });
      await fixture(tx, "lost", 23000);
      await fixture(tx, "lease", 0, true);
      const orderId = await fixture(tx, "uncertain", 23000);
      await tx.messageLog.create({ data: {
        companyId, storeId, orderId, kind: "CONFIRMATION", channel: "SMS", status: "UNCERTAIN",
        idempotencyKey: `confirmation:${orderId}:SMS`, recipientMasked: "••••91", errorCode: "SEND_IN_PROGRESS",
      } });
    });
  } else if (mode === "concurrent") {
    await db.$transaction((tx) => fixture(tx, "race", 0));
  } else if (mode === "paused") {
    await db.company.update({ where: { id: companyId }, data: { status: "SUSPENDED", suspendedAt: new Date() } });
    await db.$transaction((tx) => fixture(tx, "unpublished", 0));
  } else if (mode === "check-paused") {
    const job = await db.backgroundJob.findUniqueOrThrow({ where: { id: `${run}-recovery-unpublished` } });
    assert.equal(job.status, "PENDING");
    assert.equal(job.attempts, 0);
  } else if (mode === "resume") {
    await db.company.update({ where: { id: companyId }, data: { status: "ACTIVE", suspendedAt: null } });
  } else if (mode === "verify") {
    const jobs = await db.backgroundJob.findMany({ where: { companyId }, include: { order: { include: { messages: true } } } });
    assert.equal(jobs.length, 5);
    if (jobs.some((job) => job.status === "PENDING" || job.status === "RUNNING")) {
      process.exitCode = 2;
      return;
    }
    for (const job of jobs) {
      assert.equal(job.order?.messages.length, 1);
      if (job.id.endsWith("-uncertain")) {
        assert.equal(job.status, "FAILED");
        assert.equal(job.order?.messages[0].status, "UNCERTAIN");
        assert.equal(job.order?.messages[0].providerReference, null);
      } else {
        assert.equal(job.status, "COMPLETED");
        assert.equal(job.order?.messages[0].status, "SENT");
        assert.equal(job.attempts, job.id.endsWith("-lease") ? 2 : 1);
      }
    }
    console.log("Recovery passed: lost and unpublished jobs, abandoned lease, suspension and no resend after an uncertain attempt.");
  } else throw new Error("Unknown recovery mode.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
