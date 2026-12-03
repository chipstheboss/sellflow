import type { MessageChannel, Prisma } from "@prisma/client";
import { withCompany } from "../repositories/database";
import { willExecute } from "../lib/automation/config";
import { queueConfirmation } from "../services/automation-intents";
import { lockOrder } from "../services/orders";
import { sendOrderMessage } from "./confirmation";
import { RetryableJobError, type ClaimedJob } from "./jobs";

type Result = { state: "COMPLETED" | "FAILED" | "SKIPPED"; code?: string };

async function finish(tx: Prisma.TransactionClient, job: ClaimedJob, name: string, result: Result) {
  const now = new Date();
  const updated = await tx.backgroundJob.updateMany({
    where: { id: job.id, status: "RUNNING", leaseExpiresAt: job.lease },
    data: { status: result.state === "SKIPPED" ? "CANCELLED" : result.state,
      leaseExpiresAt: null, completedAt: now, lastErrorCode: result.code ?? null },
  });
  if (!updated.count || !job.executionId) return;
  await tx.automationExecution.updateMany({
    where: { id: job.executionId, status: "PENDING" },
    data: { status: result.state, completedAt: now, errorCode: result.code ?? null },
  });
  const labels = { COMPLETED: "exécutée", FAILED: "en échec", SKIPPED: "ignorée" };
  await tx.orderHistory.createMany({
    data: { companyId: job.companyId, orderId: job.orderId, origin: "SYSTEM", event: "AUTOMATION_EXECUTED",
      idempotencyKey: `automation:${job.executionId}`, note: `${name} · ${labels[result.state]}` },
    skipDuplicates: true,
  });
}

export async function processAutomation(job: ClaimedJob) {
  const message = await withCompany(job.companyId, async (tx) => {
    const order = await lockOrder(tx, job.companyId, job.orderId);
    const leased = await tx.backgroundJob.findFirst({
      where: { id: job.id, status: "RUNNING", leaseExpiresAt: job.lease }, select: { id: true },
    });
    if (!leased) return null;
    const execution = job.executionId && await tx.automationExecution.findFirst({
      where: { id: job.executionId, companyId: job.companyId, storeId: job.storeId, orderId: job.orderId }, include: { rule: true },
    });
    if (!execution) {
      await finish(tx, job, "Automatisation", { state: "FAILED", code: "EXECUTION_MISSING" });
      return null;
    }
    const { rule, trigger, action } = execution;
    if (execution.status !== "PENDING" || !rule.active ||
      !willExecute(trigger, order.confirmationStatus, order.deliveryStatus, Boolean(order.shipment), action)) {
      await finish(tx, job, rule.name, { state: "SKIPPED", code: !rule.active ? "RULE_DISABLED" : "ORDER_CHANGED" });
      return null;
    }
    if (action === "SEND_CONFIRMATION") {
      const store = await tx.store.findUniqueOrThrow({ where: { id: job.storeId }, select: { confirmationChannels: true } });
      if (rule.channel && !store.confirmationChannels.includes(rule.channel)) {
        await finish(tx, job, rule.name, { state: "FAILED", code: "CHANNEL_DISABLED" });
        return null;
      }
      await queueConfirmation(tx, job, rule.channel);
    } else if (action === "ASSIGN_AGENT") {
      const [agent] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM public."Membership"
        WHERE "companyId" = ${job.companyId} AND active AND role = 'AGENT'
        ORDER BY CASE WHEN id = ${order.assignedToMembershipId} THEN 0 ELSE 1 END, "createdAt", id
        LIMIT 1 FOR SHARE SKIP LOCKED`;
      if (!agent) throw new RetryableJobError("NO_ACTIVE_AGENT");
      if (agent.id !== order.assignedToMembershipId) {
        await tx.order.update({ where: { id: order.id }, data: { assignedToMembershipId: agent.id } });
        await tx.orderHistory.createMany({
          data: { companyId: job.companyId, orderId: order.id, origin: "SYSTEM", event: "ASSIGNED",
            idempotencyKey: `auto-assigned:${execution.id}`, note: "Commande affectée automatiquement à un agent actif." },
          skipDuplicates: true,
        });
      }
    } else if (action === "NOTIFY_MERCHANT") {
      const members = await tx.membership.findMany({
        where: { companyId: job.companyId, role: "MERCHANT", active: true }, select: { id: true },
      });
      const type = trigger === "ORDER_CONFIRMED" ? "ORDER_CONFIRMED" : "ORDER_CANCELLED";
      await tx.notification.createMany({
        data: members.map(({ id }) => ({ companyId: job.companyId, orderId: job.orderId, recipientMembershipId: id,
          type, idempotencyKey: `${type}:${job.orderId}` })),
        skipDuplicates: true,
      });
    } else if (action === "SEND_REMINDER" || action === "SEND_THANK_YOU") {
      const store = await tx.store.findUniqueOrThrow({
        where: { id: job.storeId }, select: { confirmationChannels: true },
      });
      const customer = await tx.customer.findUniqueOrThrow({ where: { id: order.customerId }, select: { email: true, phone: true } });
      const channels = store.confirmationChannels;
      const channel: MessageChannel | undefined = rule.channel ??
        channels.find((candidate) => candidate === "EMAIL" ? Boolean(customer.email) : Boolean(customer.phone)) ?? channels[0];
      if (!channel || !channels.includes(channel)) {
        await finish(tx, job, rule.name, { state: "FAILED", code: "CHANNEL_DISABLED" });
        return null;
      }
      return { name: rule.name, channel, kind: action === "SEND_REMINDER" ? "REMINDER" as const : "THANK_YOU" as const };
    } else if (action === "MARK_READY_TO_SHIP") {
      const customer = await tx.customer.findUniqueOrThrow({ where: { id: order.customerId }, select: { phone: true } });
      const lines = await tx.orderItem.count({ where: { companyId: job.companyId, orderId: order.id } });
      if (!lines || !order.shippingAddress.trim() || !/^\+?\d{8,15}$/.test(customer.phone)) {
        await finish(tx, job, rule.name, { state: "FAILED", code: "INCOMPLETE_ORDER" });
        return null;
      }
    } else {
      await finish(tx, job, rule.name, { state: "SKIPPED", code: "ACTION_NOT_SUPPORTED" });
      return null;
    }
    // Eligibility plus this execution are the source of the ready-to-ship list.
    await finish(tx, job, rule.name, { state: "COMPLETED" });
    return null;
  });
  if (!message) return;
  const sent = await sendOrderMessage(job, message.kind, message.channel);
  await withCompany(job.companyId, async (tx) => {
    await lockOrder(tx, job.companyId, job.orderId);
    await finish(tx, job, message.name, sent === "SENT"
      ? { state: "COMPLETED" } : sent === "SKIPPED" ? { state: "SKIPPED", code: "ORDER_CHANGED" }
        : { state: "FAILED", code: sent === "UNCERTAIN" ? "DELIVERY_UNCERTAIN" : "NO_CHANNEL_DELIVERED" });
  });
}
