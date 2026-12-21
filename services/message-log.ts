import { createHash } from "node:crypto";
import type { MessageChannel, MessageStatus, Prisma } from "@prisma/client";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { confirmationPurpose } from "@/lib/automation/config";
import { eligibleMessage, messageChannels, messageErrors, messageStatuses, resendKey } from "@/lib/messages";
import { OrderInputError, parisDay } from "@/lib/orders/rules";
import { lockOrder } from "./orders";

export function safeMessageLog<T extends { recipientMasked: string; providerReference: string | null; errorCode: string | null }>(entry: T) {
  return {
    ...entry,
    recipientMasked: /^(?:••••\d{2}|[\p{L}\p{N}]•••@•••)$/u.test(entry.recipientMasked) ? entry.recipientMasked : "Masqué",
    providerReference: entry.providerReference ? createHash("sha256").update(entry.providerReference).digest("hex").slice(0, 12) : null,
    errorCode: entry.errorCode && (Object.hasOwn(messageErrors, entry.errorCode) ? entry.errorCode : "UNCLASSIFIED"),
  };
}

export function messageLog(actor: Actor, companyId: string, filters: Record<string, string | undefined>) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const { channel, status, store, order, from, to } = filters;
    if ((channel && !Object.hasOwn(messageChannels, channel)) || (status && !Object.hasOwn(messageStatuses, status))) {
      throw new AccessError(400, "Filtre de message invalide.");
    }
    let gte: Date | undefined;
    let lt: Date | undefined;
    try {
      gte = from ? parisDay(from) : undefined;
      lt = to ? parisDay(to, true) : undefined;
      if (gte && lt && gte >= lt) throw new OrderInputError("La date de début doit précéder ou coïncider avec la date de fin.");
    } catch (error) {
      if (error instanceof OrderInputError) throw new AccessError(400, error.message);
      throw error;
    }
    const where: Prisma.MessageLogWhereInput = {
      companyId, storeId: store || undefined, orderId: order || undefined,
      channel: channel ? channel as MessageChannel : undefined, status: status ? status as MessageStatus : undefined,
      createdAt: gte || lt ? { gte, lt } : undefined,
    };
    const total = await tx.messageLog.count({ where });
    const pages = Math.max(1, Math.ceil(total / 20));
    const page = Math.min(pages, /^\d{1,8}$/.test(filters.page ?? "") ? Math.max(1, Number(filters.page)) : 1);
    const rows = await tx.messageLog.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 20, skip: (page - 1) * 20,
      select: { id: true, storeId: true, channel: true, kind: true, status: true, recipientMasked: true, errorCode: true,
        providerReference: true, providerStatus: true, createdAt: true, sentAt: true, templateId: true,
        order: { select: { id: true, reference: true, confirmationStatus: true, deliveryStatus: true } } },
    });
    const jobs = await tx.backgroundJob.findMany({
      where: { companyId, idempotencyKey: { in: rows.map(({ id }) => resendKey(id)) } },
      select: { idempotencyKey: true, status: true },
    });
    const scheduled = new Map(jobs.map((job) => [job.idempotencyKey, job.status]));
    const stores = await tx.store.findMany({ where: { companyId }, select: { id: true, name: true }, orderBy: { name: "asc" } });
    const names = new Map(stores.map((entry) => [entry.id, entry.name]));
    return { total, page, pages, stores, messages: rows.map(({ order: purchase, storeId, templateId, ...row }) => ({
      ...safeMessageLog(row), orderId: purchase.id, reference: purchase.reference, storeName: names.get(storeId),
      customTemplate: Boolean(templateId), resendStatus: scheduled.get(resendKey(row.id)) ?? null,
      canResend: ["FAILED", "UNCERTAIN"].includes(row.status) && eligibleMessage(row.kind, purchase.confirmationStatus, purchase.deliveryStatus),
    })) };
  });
}

export function scheduleResend(actor: Actor, companyId: string, messageId: string, body: Record<string, unknown>) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx, { membership }) => {
    const target = await tx.messageLog.findFirst({ where: { companyId, id: messageId }, select: { orderId: true } });
    if (!target) throw new AccessError(404, "Message introuvable.");
    const order = await lockOrder(tx, companyId, target.orderId);
    const source = await tx.messageLog.findFirstOrThrow({ where: { companyId, id: messageId } });
    const idempotencyKey = resendKey(messageId);
    const existing = await tx.backgroundJob.findUnique({
      where: { companyId_idempotencyKey: { companyId, idempotencyKey } }, select: { id: true, status: true },
    });
    if (existing) return existing;
    if (!["FAILED", "UNCERTAIN"].includes(source.status) || !eligibleMessage(source.kind, order.confirmationStatus, order.deliveryStatus)) {
      throw new AccessError(409, "Ce message ne peut plus être renvoyé.");
    }
    if (source.channel === "EMAIL") {
      const customer = await tx.customer.findFirst({
        where: { companyId, id: order.customerId }, select: { email: true },
      });
      if (!customer?.email || !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(customer.email)) {
        throw new AccessError(409, "Corrigez l’adresse e-mail du client dans la commande avant de renvoyer le message.");
      }
    }
    const transportRetry: Prisma.BackgroundJobWhereInput = {
      status: { in: ["PENDING", "PUBLISHED"] }, lastErrorCode: "RETRYABLE_TRANSPORT",
    };
    const active = await tx.backgroundJob.findFirst({
      where: { companyId, orderId: order.id, OR: [
        { type: "SEND_MESSAGE", status: { in: ["PENDING", "PUBLISHED", "RUNNING"] } },
        { type: { in: ["REMIND_CUSTOMER", "RUN_AUTOMATION"] }, status: "RUNNING" },
        ...(source.errorCode === "RETRYABLE_TRANSPORT" ? [transportRetry] : []),
      ] }, select: { id: true },
    });
    if (active) throw new AccessError(409, "Un traitement d’envoi est encore en cours. Actualisez le journal.");
    const otherSent = await tx.messageLog.findFirst({
      where: { companyId, orderId: order.id, kind: source.kind, status: "SENT" }, select: { id: true },
    });
    if ((source.status === "UNCERTAIN" || otherSent) && body.acknowledgeDuplicate !== true) {
      throw new AccessError(409, "Le client a peut-être déjà reçu ce message. Confirmez explicitement le risque de doublon.");
    }
    return tx.backgroundJob.create({
      data: { companyId, storeId: source.storeId, orderId: order.id, type: "SEND_MESSAGE", idempotencyKey,
        payload: { purpose: confirmationPurpose, resendOf: source.id, acknowledgeDuplicate: body.acknowledgeDuplicate === true,
          requestedBy: membership.id } },
      select: { id: true, status: true },
    });
  });
}
