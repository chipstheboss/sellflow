import type { MessageChannel, Prisma } from "@prisma/client";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { lockOrder } from "./orders";
import { queueConfirmation } from "./automation-intents";
import { safeMessageLog } from "./message-log";

export function requestConfirmation(actor: Actor, companyId: string, orderId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const order = await lockOrder(tx, companyId, orderId);
    const idempotencyKey = `order-confirmation:${orderId}`;
    const where = { companyId_idempotencyKey: { companyId, idempotencyKey } };
    const existing = await tx.backgroundJob.findUnique({ where, select: { id: true, status: true } });
    if (existing) return existing;
    if (!["TO_PROCESS", "PENDING"].includes(order.confirmationStatus)) throw new AccessError(409, "Cette commande a déjà une décision.");
    return queueConfirmation(tx, { companyId, orderId, storeId: order.storeId });
  });
}

export async function confirmationJournal(tx: Prisma.TransactionClient, companyId: string, orderId: string) {
  const job = await tx.backgroundJob.findUnique({
    where: { companyId_idempotencyKey: { companyId, idempotencyKey: `order-confirmation:${orderId}` } },
    select: { status: true },
  });
  const messages = await tx.messageLog.findMany({
    where: { companyId, orderId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, kind: true, channel: true, status: true, recipientMasked: true, providerReference: true, providerStatus: true, errorCode: true, createdAt: true, sentAt: true },
  });
  return { job, messages: messages.map((message) => ({ ...safeMessageLog(message), previewAvailable:
    message.channel === "SMS" || (message.channel === "WHATSAPP" && message.providerReference?.startsWith("whatsapp-simulated-") === true),
  })) };
}

export function readJournal(actor: Actor, companyId: string, orderId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    if (!await tx.order.findFirst({ where: { id: orderId, companyId }, select: { id: true } })) {
      throw new AccessError(404, "Commande inaccessible.");
    }
    return confirmationJournal(tx, companyId, orderId);
  });
}

export async function readSmsPreview(actor: Actor, companyId: string, orderId: string, messageId: string) {
  await tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const record = await tx.messageLog.findFirst({
      where: { companyId, orderId, id: messageId, status: "SENT", OR: [
        { channel: "SMS" }, { channel: "WHATSAPP", providerReference: { startsWith: "whatsapp-simulated-" } },
      ] }, select: { id: true },
    });
    if (!record) throw new AccessError(404, "SMS introuvable.");
  });
  const endpoint = process.env.SMS_SIMULATOR_URL;
  const key = process.env.SMS_SIMULATOR_KEY;
  if (!endpoint || !key) throw new AccessError(502, "Le simulateur SMS est indisponible.");
  let response: Response;
  try {
    response = await fetch(new URL(`/sms/${encodeURIComponent(messageId)}`, endpoint), {
      headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(3000),
    });
  } catch {
    throw new AccessError(502, "Le simulateur SMS est indisponible.");
  }
  if (response.status === 404) throw new AccessError(404, "L’aperçu SMS a expiré.");
  if (!response.ok) throw new AccessError(502, "Le simulateur SMS est indisponible.");
  return response.json();
}

export function maskRecipient(channel: MessageChannel, address: string | null) {
  if (!address) return "—";
  return channel !== "EMAIL" ? `••••${address.slice(-2)}` : `${address[0]}•••@•••`;
}
