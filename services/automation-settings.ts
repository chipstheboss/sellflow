import { integrationMode } from "@/lib/integrations/config";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { rules } from "@/lib/automation/config";
import type { MessageChannel } from "@prisma/client";

export function automationSettings(actor: Actor, companyId: string, storeId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const store = await tx.store.findFirst({ where: { companyId, id: storeId }, select: { id: true } });
    if (!store) throw new AccessError(404, "Boutique introuvable.");
    const existing = await tx.automationRule.findMany({ where: { companyId, storeId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    const jobs = await tx.backgroundJob.findMany({
      where: { companyId, storeId, OR: [
        { payload: { path: ["purpose"], equals: "ORDER_AUTOMATION" } },
        { payload: { path: ["purpose"], equals: "ORDER_CONFIRMATION" } },
      ] },
      select: { id: true, type: true, status: true, runAt: true, attempts: true, lastErrorCode: true,
        idempotencyKey: true, order: { select: { id: true, reference: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 30,
    });
    const ids = jobs.filter((job) => job.idempotencyKey.startsWith("automation:")).map((job) => job.idempotencyKey.slice(11));
    const executions = await tx.automationExecution.findMany({
      where: { companyId, storeId, id: { in: ids } }, select: { id: true, action: true, status: true, errorCode: true, rule: { select: { name: true } } },
    });
    const byId = new Map(executions.map((execution) => [execution.id, execution]));
    return {
      rules: rules.map((rule) => {
        const row = existing.find((item) => item.trigger === rule.trigger && item.action === rule.action);
        return { key: rule.key, name: rule.name, message: rule.message,
          delayMinutes: row?.delayMinutes ?? rule.delayMinutes, active: row?.active ?? rule.active, channel: row?.channel ?? null };
      }),
      jobs: jobs.map((job) => ({ ...job, execution: byId.get(job.idempotencyKey.slice(11)) ?? null })),
    };
  });
}

export function saveAutomationSettings(actor: Actor, companyId: string, storeId: string, body: Record<string, unknown>) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM public."Store" WHERE "companyId" = ${companyId} AND id = ${storeId} FOR UPDATE`;
    if (!locked.length) throw new AccessError(404, "Boutique introuvable.");
    const fields = rules.map((rule) => {
      const input = body[rule.key];
      if (!input || typeof input !== "object") throw new AccessError(400, "Configuration de règle manquante.");
      const { active, delayMinutes, channel } = input as Record<string, unknown>;
      if (channel === "SMS" && integrationMode() !== "simulated") throw new AccessError(400, "SMS indisponible. Choisissez l’e-mail.");
      if (typeof active !== "boolean" || typeof delayMinutes !== "number" || !Number.isInteger(delayMinutes)
        || delayMinutes < 0 || delayMinutes > 43200 || (channel !== null && channel !== "EMAIL" && channel !== "SMS" && channel !== "WHATSAPP")
        || (!rule.message && channel !== null)) {
        throw new AccessError(400, "Chaque délai doit être un entier de 0 à 43 200 minutes.");
      }
      return { rule, active, delayMinutes, channel: channel as MessageChannel | null };
    });
    const reminder = fields.find(({ rule }) => rule.key === "reminder")!;
    const assignment = fields.find(({ rule }) => rule.key === "assignment")!;
    if (reminder.active && assignment.active && assignment.delayMinutes < reminder.delayMinutes) {
      throw new AccessError(400, "Le délai d’affectation doit être au moins égal à celui de la relance.");
    }
    for (const { rule, ...data } of fields) {
      const row = await tx.automationRule.findFirst({
        where: { companyId, storeId, trigger: rule.trigger, action: rule.action },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true },
      });
      if (row) await tx.automationRule.update({ where: { id: row.id }, data });
      else await tx.automationRule.create({ data: { ...data, companyId, storeId, trigger: rule.trigger, action: rule.action, name: rule.name } });
    }
    return { updated: true };
  });
}

export function notifications(actor: Actor, companyId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], (tx, { membership }) => tx.notification.findMany({
    where: { companyId, recipientMembershipId: membership.id },
    select: { id: true, type: true, createdAt: true, order: { select: { id: true, reference: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 20,
  }));
}
