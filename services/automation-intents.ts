import type { AutomationTrigger, MessageChannel, Prisma } from "@prisma/client";
import { automationPurpose, confirmationPurpose, rules } from "../lib/automation/config";

type Scope = { companyId: string; storeId: string; orderId: string };

export async function initializeRules(tx: Prisma.TransactionClient, companyId: string, storeId: string) {
  await tx.automationRule.createMany({
    data: rules.map(({ action, trigger, active, delayMinutes, name }) => ({
      companyId, storeId, action, trigger, active, delayMinutes, name,
    })),
  });
}

export async function enqueueRules(tx: Prisma.TransactionClient, scope: Scope, trigger: AutomationTrigger, at = new Date()) {
  const configured = await tx.automationRule.findMany({
    where: { companyId: scope.companyId, storeId: scope.storeId, trigger, active: true },
    distinct: ["action"], orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  for (const rule of configured) {
    const where = { companyId_ruleId_orderId_trigger: { companyId: scope.companyId, ruleId: rule.id, orderId: scope.orderId, trigger } };
    const execution = await tx.automationExecution.upsert({
      where, create: { ...scope, ruleId: rule.id, trigger, action: rule.action }, update: {},
      select: { id: true },
    });
    await tx.backgroundJob.createMany({
      data: {
        ...scope, type: rule.action === "SEND_REMINDER" ? "REMIND_CUSTOMER" : rule.action === "ASSIGN_AGENT" ? "ASSIGN_AGENT" : "RUN_AUTOMATION",
        idempotencyKey: `automation:${execution.id}`, payload: { purpose: automationPurpose, executionId: execution.id },
        runAt: new Date(at.getTime() + rule.delayMinutes * 60000),
      },
      skipDuplicates: true,
    });
  }
}

// The caller holds the order lock. Manual and rule-driven sends share the same intention.
export async function queueConfirmation(tx: Prisma.TransactionClient, scope: Scope, channel?: MessageChannel | null) {
  const idempotencyKey = `order-confirmation:${scope.orderId}`;
  const existing = await tx.backgroundJob.findUnique({
    where: { companyId_idempotencyKey: { companyId: scope.companyId, idempotencyKey } }, select: { id: true, status: true },
  });
  if (existing) return existing;
  const store = await tx.store.findUniqueOrThrow({
    where: { companyId_id: { companyId: scope.companyId, id: scope.storeId } }, select: { confirmationChannels: true },
  });
  return tx.backgroundJob.create({
    data: { companyId: scope.companyId, storeId: scope.storeId, orderId: scope.orderId,
      type: "SEND_MESSAGE", idempotencyKey, payload: { purpose: confirmationPurpose, channels: channel ? [channel] : store.confirmationChannels } },
    select: { id: true, status: true },
  });
}

export async function cancelUnanswered(tx: Prisma.TransactionClient, companyId: string, orderId: string) {
  const now = new Date();
  await tx.backgroundJob.updateMany({
    where: { companyId, orderId, type: { in: ["REMIND_CUSTOMER", "ASSIGN_AGENT"] }, status: { in: ["PENDING", "PUBLISHED", "RUNNING"] } },
    data: { status: "CANCELLED", leaseExpiresAt: null, completedAt: now },
  });
  await tx.automationExecution.updateMany({
    where: { companyId, orderId, trigger: "NO_ANSWER", status: "PENDING" },
    data: { status: "SKIPPED", completedAt: now, errorCode: "DECISION_RECORDED" },
  });
}
