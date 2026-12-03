import { PrismaClient } from "@prisma/client";
import { automationPurpose, confirmationPurpose, retryDelay } from "../lib/automation/config";
import { withCompany } from "../repositories/database";
import { notifyMerchants } from "../services/notification-events";

export type JobPointer = { id: string; companyId: string };
export const orderJobName = "send-order-confirmation"; // Preserve the name of jobs already in Redis.
const url = process.env.DISPATCH_DATABASE_URL;
const dispatcher = url ? new PrismaClient({ datasourceUrl: url }) : null;

export function pendingJobs() {
  if (!dispatcher) return Promise.resolve([]);
  return dispatcher.$queryRaw<(JobPointer & { runAt: Date })[]>`SELECT * FROM public.sellflow_due_jobs()`;
}

export async function closeDispatcher() { await dispatcher?.$disconnect(); }

export class RetryableJobError extends Error {}

function leaseSeconds() {
  const seconds = Number(process.env.AUTOMATION_LEASE_SECONDS);
  return Number.isInteger(seconds) && seconds >= 5 && seconds <= 600 ? seconds : 120;
}

export async function claimJob({ id, companyId }: JobPointer) {
  return withCompany(companyId, async (tx) => {
    await tx.$queryRaw`SELECT id FROM public."BackgroundJob" WHERE id = ${id} AND "companyId" = ${companyId} FOR UPDATE`;
    const job = await tx.backgroundJob.findFirst({ where: { id, companyId } });
    if (!job?.orderId || !job.payload || typeof job.payload !== "object" || Array.isArray(job.payload)) return null;
    const purpose = job.payload.purpose;
    if (purpose !== automationPurpose && purpose !== confirmationPurpose) return null;
    const now = new Date();
    const waiting = job.status === "PENDING" || job.status === "PUBLISHED";
    const abandoned = job.status === "RUNNING" && job.leaseExpiresAt && job.leaseExpiresAt <= now;
    if (job.runAt > now || (!waiting && !abandoned)) return null;
    const executionId = typeof job.payload.executionId === "string" ? job.payload.executionId : null;
    if (job.attempts >= job.maxAttempts) {
      const error = job.lastErrorCode ?? "ATTEMPTS_EXHAUSTED";
      await tx.backgroundJob.update({ where: { id }, data: { status: "FAILED", leaseExpiresAt: null, completedAt: now, lastErrorCode: error } });
      if (purpose === confirmationPurpose) await notifyMerchants(tx, companyId, job.orderId, "MESSAGE_FAILED", id);
      if (executionId) await tx.automationExecution.updateMany({
        where: { id: executionId, status: "PENDING" }, data: { status: "FAILED", completedAt: now, errorCode: error },
      });
      return null;
    }
    const lease = new Date(now.getTime() + leaseSeconds() * 1000);
    await tx.backgroundJob.update({ where: { id }, data: { status: "RUNNING", leaseExpiresAt: lease, attempts: { increment: 1 } } });
    return { id, companyId, orderId: job.orderId, storeId: job.storeId, purpose, executionId, payload: job.payload,
      lease, attempts: job.attempts + 1, maxAttempts: job.maxAttempts };
  });
}

export type ClaimedJob = NonNullable<Awaited<ReturnType<typeof claimJob>>>;

export async function retryJob(job: ClaimedJob, error: unknown) {
  const code = error instanceof RetryableJobError ? error.message : "EXECUTION_ERROR";
  const retry = job.attempts < job.maxAttempts;
  const now = new Date();
  return withCompany(job.companyId, async (tx) => {
    if (!retry && job.executionId) {
      await tx.$queryRaw`SELECT id FROM public."Order" WHERE "companyId" = ${job.companyId} AND id = ${job.orderId} FOR UPDATE`;
    }
    const changed = await tx.backgroundJob.updateMany({
      where: { id: job.id, status: "RUNNING", leaseExpiresAt: job.lease },
      data: {
        status: retry ? "PENDING" : "FAILED", leaseExpiresAt: null, lastErrorCode: code,
        runAt: retry ? new Date(now.getTime() + retryDelay(job.attempts)) : undefined, completedAt: retry ? null : now,
      },
    });
    if (changed.count && !retry && job.purpose === confirmationPurpose) {
      await notifyMerchants(tx, job.companyId, job.orderId, "MESSAGE_FAILED", job.id);
    }
    if (changed.count && !retry && job.executionId) {
      await tx.automationExecution.updateMany({
        where: { id: job.executionId, status: "PENDING" }, data: { status: "FAILED", errorCode: code, completedAt: now },
      });
      const execution = await tx.automationExecution.findUnique({ where: { id: job.executionId }, select: { rule: { select: { name: true } } } });
      if (execution) await tx.orderHistory.createMany({
        data: { companyId: job.companyId, orderId: job.orderId, origin: "SYSTEM", event: "AUTOMATION_EXECUTED",
          idempotencyKey: `automation:${job.executionId}`, note: `${execution.rule.name} · tentatives épuisées` },
        skipDuplicates: true,
      });
    }
  });
}
