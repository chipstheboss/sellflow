import { PrismaClient, type MessageChannel, type Prisma } from "@prisma/client";
import { withCompany } from "../repositories/database";
import { defaultTemplateBodies, templateLabels } from "../lib/management/config";
import { newToken, digest } from "../lib/confirmation/security";
import { sendConfirmationEmail, sendSimulatedSms } from "../lib/confirmation/messages";
import { confirmationPurpose, maskRecipient } from "../services/confirmation-send";
import { lockOrder, transitionConfirmation } from "../services/orders";

export type ConfirmationJob = { id: string; companyId: string };
export const confirmationQueueJob = "send-order-confirmation";

const url = process.env.DISPATCH_DATABASE_URL;
const dispatcher = url ? new PrismaClient({ datasourceUrl: url }) : null;

export function pendingConfirmations() {
  if (!dispatcher) return Promise.resolve([]);
  return dispatcher.$queryRaw<ConfirmationJob[]>`SELECT * FROM public.sellflow_pending_confirmations()`;
}

export async function closeConfirmationDispatcher() {
  await dispatcher?.$disconnect();
}

function render(text: string, values: Record<string, string>) {
  return text.replace(/\{\{\s*([A-Za-z]+)\s*\}\}/g, (_, key: string) => values[key] ?? "");
}

function channelsFrom(payload: Prisma.JsonValue) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload) || payload.purpose !== confirmationPurpose) return [];
  return Array.isArray(payload.channels)
    ? [...new Set(payload.channels.filter((item): item is MessageChannel => item === "SMS" || item === "EMAIL"))] : [];
}

async function claim({ id, companyId }: ConfirmationJob) {
  return withCompany(companyId, async (tx) => {
    await tx.$queryRaw`SELECT id FROM public."BackgroundJob" WHERE id = ${id} AND "companyId" = ${companyId} FOR UPDATE`;
    const job = await tx.backgroundJob.findFirst({ where: { id, companyId, type: "SEND_MESSAGE" } });
    if (!job?.orderId) return null;
    const channels = channelsFrom(job.payload);
    if (!channels.length) return null;
    const now = new Date();
    if (job.runAt > now || (job.status !== "PENDING" && !(job.status === "RUNNING" && job.leaseExpiresAt && job.leaseExpiresAt <= now))) {
      return null;
    }
    if (job.attempts >= job.maxAttempts) {
      await tx.backgroundJob.update({ where: { id }, data: { status: "FAILED", leaseExpiresAt: null, completedAt: now, lastErrorCode: "ATTEMPTS_EXHAUSTED" } });
      return null;
    }
    const lease = new Date(now.getTime() + 120_000);
    await tx.backgroundJob.update({ where: { id }, data: { status: "RUNNING", leaseExpiresAt: lease, attempts: { increment: 1 } } });
    return { id, companyId, orderId: job.orderId, storeId: job.storeId, channels, lease };
  });
}

type Claimed = NonNullable<Awaited<ReturnType<typeof claim>>>;

async function reserve(job: Claimed, channel: MessageChannel) {
  return withCompany(job.companyId, async (tx) => {
    const locked = await lockOrder(tx, job.companyId, job.orderId);
    if (locked.confirmationStatus !== "TO_PROCESS" && locked.confirmationStatus !== "PENDING") return null;
    const idempotencyKey = `confirmation:${job.orderId}:${channel}`;
    if (await tx.messageLog.findUnique({
      where: { companyId_idempotencyKey: { companyId: job.companyId, idempotencyKey } }, select: { id: true },
    })) return null;

    const order = await tx.order.findUniqueOrThrow({
      where: { id: job.orderId }, include: { customer: true, store: true },
    });
    const template = await tx.messageTemplate.findUnique({
      where: { companyId_storeId_channel_kind: { companyId: job.companyId, storeId: job.storeId, channel, kind: "CONFIRMATION" } },
    });
    const recipient = channel === "SMS" ? order.customer.phone : order.customer.email;
    const validRecipient = recipient && (channel === "SMS" ? /^\+?\d{8,15}$/.test(recipient) : /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(recipient));
    const log = await tx.messageLog.create({
      data: {
        companyId: job.companyId, storeId: job.storeId, orderId: job.orderId, channel, kind: "CONFIRMATION",
        recipientMasked: maskRecipient(channel, recipient), status: validRecipient ? "UNCERTAIN" : "FAILED",
        errorCode: validRecipient ? "SEND_IN_PROGRESS" : "RECIPIENT_UNAVAILABLE",
        idempotencyKey, templateId: template?.id,
      },
    });
    if (!validRecipient || !recipient) return null;

    const token = newToken();
    const now = new Date();
    const ttl = order.store.confirmationTtlMinutes;
    const tokenRow = await tx.confirmationToken.create({
      data: {
        companyId: job.companyId, orderId: job.orderId, tokenHash: digest(token), createdAt: now,
        expiresAt: new Date(now.getTime() + ttl * 60000),
      }, select: { id: true },
    });
    const link = new URL("/confirmation", process.env.PUBLIC_BASE_URL || "http://localhost:3000");
    link.hash = token;
    const values = {
      confirmationLink: link.href, customerName: order.customer.name, reference: order.reference,
      storeName: order.store.name, codAmount: order.codAmount.toFixed(2),
    };
    const body = template?.body ?? defaultTemplateBodies.CONFIRMATION;
    return {
      id: log.id, tokenId: tokenRow.id, recipient, recipientMasked: log.recipientMasked,
      sender: order.store.senderName ?? order.store.name,
      subject: render(template?.subject ?? templateLabels.CONFIRMATION, values),
      text: render(body.includes("{{confirmationLink}}") ? body : body + "\n\n{{confirmationLink}}", values),
    };
  });
}

async function sendChannel(job: Claimed, channel: MessageChannel) {
  const message = await reserve(job, channel);
  if (!message) return;
  let providerReference: string;
  try {
    providerReference = channel === "SMS"
      ? sendSimulatedSms(message.id, { sender: message.sender, text: message.text, recipientMasked: message.recipientMasked })
      : await sendConfirmationEmail(message.recipient, message.subject, message.text, message.id);
  } catch (error) {
    const smtp = error as { code?: string; responseCode?: number };
    const rejected = smtp.code === "EENVELOPE" && typeof smtp.responseCode === "number" && smtp.responseCode >= 500;
    await withCompany(job.companyId, async (tx) => {
      if (rejected) await tx.confirmationToken.update({ where: { id: message.tokenId }, data: { revokedAt: new Date() } });
      await tx.messageLog.update({
        where: { id: message.id },
        data: { status: rejected ? "FAILED" : "UNCERTAIN", errorCode: rejected ? "PROVIDER_REJECTED" : "DELIVERY_UNCERTAIN" },
      });
    });
    return;
  }

  await withCompany(job.companyId, async (tx) => {
    const order = await lockOrder(tx, job.companyId, job.orderId);
    await tx.messageLog.update({
      where: { id: message.id }, data: { status: "SENT", sentAt: new Date(), providerReference, errorCode: null },
    });
    if (order.confirmationStatus === "TO_PROCESS") {
      await transitionConfirmation(tx, job.companyId, job.orderId, "PENDING", {
        actorMembershipId: null, origin: "SYSTEM", note: "Demande de confirmation envoyée.",
      });
    }
  });
}

export async function processConfirmation(data: ConfirmationJob) {
  const job = await claim(data);
  if (!job) return;
  for (const channel of job.channels) await sendChannel(job, channel);
  await withCompany(job.companyId, async (tx) => {
    const sent = await tx.messageLog.count({ where: { companyId: job.companyId, orderId: job.orderId, kind: "CONFIRMATION", status: "SENT" } });
    const order = await tx.order.findUniqueOrThrow({ where: { id: job.orderId }, select: { confirmationStatus: true } });
    const closed = order.confirmationStatus !== "TO_PROCESS" && order.confirmationStatus !== "PENDING";
    await tx.backgroundJob.updateMany({
      where: { id: job.id, status: "RUNNING", leaseExpiresAt: job.lease },
      data: {
        status: sent ? "COMPLETED" : closed ? "CANCELLED" : "FAILED", leaseExpiresAt: null,
        completedAt: new Date(), lastErrorCode: sent || closed ? null : "NO_CHANNEL_DELIVERED",
      },
    });
  });
}
