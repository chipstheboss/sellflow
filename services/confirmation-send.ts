import type { MessageChannel, Prisma } from "@prisma/client";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { lockOrder } from "./orders";

export const confirmationPurpose = "ORDER_CONFIRMATION";

export function requestConfirmation(actor: Actor, companyId: string, orderId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const order = await lockOrder(tx, companyId, orderId);
    const idempotencyKey = `order-confirmation:${orderId}`;
    const where = { companyId_idempotencyKey: { companyId, idempotencyKey } };
    const existing = await tx.backgroundJob.findUnique({ where, select: { id: true, status: true } });
    if (existing) return existing;
    if (!["TO_PROCESS", "PENDING"].includes(order.confirmationStatus)) throw new AccessError(409, "Cette commande a déjà une décision.");
    const store = await tx.store.findUniqueOrThrow({
      where: { companyId_id: { companyId, id: order.storeId } }, select: { confirmationChannels: true },
    });
    return tx.backgroundJob.create({
      data: {
        companyId, orderId, storeId: order.storeId, type: "SEND_MESSAGE", idempotencyKey,
        payload: { purpose: confirmationPurpose, channels: store.confirmationChannels },
      },
      select: { id: true, status: true },
    });
  });
}

export async function confirmationJournal(tx: Prisma.TransactionClient, companyId: string, orderId: string) {
  const job = await tx.backgroundJob.findUnique({
    where: { companyId_idempotencyKey: { companyId, idempotencyKey: `order-confirmation:${orderId}` } },
    select: { status: true },
  });
  const messages = await tx.messageLog.findMany({
    where: { companyId, orderId, kind: "CONFIRMATION" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, channel: true, status: true, recipientMasked: true, providerReference: true, errorCode: true, createdAt: true, sentAt: true },
  });
  return { job, messages };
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
      where: { companyId, orderId, id: messageId, channel: "SMS", status: "SENT" }, select: { id: true },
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
  return channel === "SMS" ? `••••${address.slice(-2)}` : `${address[0]}•••@•••`;
}
