import type { MessageChannel, MessageKind } from "@prisma/client";
import { withCompany } from "../repositories/database";
import { defaultTemplateBodies, templateLabels } from "../lib/management/config";
import { newToken, digest } from "../lib/confirmation/security";
import { sendConfirmationEmail, sendSimulatedSms } from "../lib/confirmation/messages";
import { maskRecipient } from "../services/confirmation-send";
import { lockOrder, transitionConfirmation } from "../services/orders";
import { RetryableJobError, type ClaimedJob } from "./jobs";
import { eligibleMessage, resendKey } from "../lib/messages";
import { notifyMerchants } from "../services/notification-events";

type Outcome = "SENT" | "FAILED" | "UNCERTAIN" | "SKIPPED";
const terminal = ["CONFIRMED", "CANCELLED", "NO_ANSWER"];

function render(text: string, values: Record<string, string>) {
  return text.replace(/\{\{\s*([A-Za-z]+)\s*\}\}/g, (_, key: string) => values[key] ?? "");
}

async function reserve(job: ClaimedJob, kind: MessageKind, channel: MessageChannel) {
  return withCompany(job.companyId, async (tx) => {
    const locked = await lockOrder(tx, job.companyId, job.orderId);
    if (!eligibleMessage(kind, locked.confirmationStatus, locked.deliveryStatus)) return { outcome: "SKIPPED" as const };
    const active = await tx.backgroundJob.findFirst({
      where: { id: job.id, status: "RUNNING", leaseExpiresAt: job.lease }, select: { id: true },
    });
    if (!active) return { outcome: "SKIPPED" as const };
    if (job.executionId) {
      const execution = await tx.automationExecution.findFirst({
        where: { id: job.executionId, orderId: job.orderId, status: "PENDING", rule: { active: true } }, select: { id: true },
      });
      if (!execution) return { outcome: "SKIPPED" as const };
    }

    const resendOf = typeof job.payload.resendOf === "string" ? job.payload.resendOf : null;
    if (resendOf) {
      const source = await tx.messageLog.findFirst({
        where: { id: resendOf, companyId: job.companyId, orderId: job.orderId, kind, channel },
        select: { status: true },
      });
      if (!source || !["FAILED", "UNCERTAIN"].includes(source.status)) return { outcome: "SKIPPED" as const };
      if (job.payload.acknowledgeDuplicate !== true && (source.status === "UNCERTAIN" || await tx.messageLog.count({
        where: { companyId: job.companyId, orderId: job.orderId, kind, status: "SENT", idempotencyKey: { not: resendKey(resendOf) } },
      }))) return { outcome: "SKIPPED" as const };
    }
    const key = resendOf ? resendKey(resendOf) : kind === "CONFIRMATION"
      ? `confirmation:${job.orderId}:${channel}` : `${kind.toLowerCase()}:${job.orderId}`;
    const previous = await tx.messageLog.findUnique({ where: { companyId_idempotencyKey: { companyId: job.companyId, idempotencyKey: key } } });
    if (previous && previous.errorCode !== "RETRYABLE_TRANSPORT") {
      if (previous.status !== "SENT") await notifyMerchants(tx, job.companyId, job.orderId, "MESSAGE_FAILED", previous.id);
      return { outcome: previous.status === "QUEUED" ? "UNCERTAIN" as const : previous.status };
    }

    // A transient retry keeps the original channel and reuses the journal row.
    channel = previous?.channel ?? channel;
    const order = await tx.order.findUniqueOrThrow({ where: { id: job.orderId }, include: { customer: true, store: true } });
    const enabled = order.store.confirmationChannels.includes(channel);
    const template = await tx.messageTemplate.findUnique({
      where: { companyId_storeId_channel_kind: { companyId: job.companyId, storeId: job.storeId, channel, kind } },
    });
    const recipient = channel === "SMS" ? order.customer.phone : order.customer.email;
    const valid = recipient && (channel === "SMS" ? /^\+?\d{8,15}$/.test(recipient) : /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(recipient));
    const recipientMasked = maskRecipient(channel, recipient);
    const state = { recipientMasked, status: valid && enabled ? "UNCERTAIN" as const : "FAILED" as const,
      errorCode: !enabled ? "CHANNEL_DISABLED" : valid ? "SEND_IN_PROGRESS" : "RECIPIENT_UNAVAILABLE", templateId: template?.id ?? null };
    const log = previous
      ? await tx.messageLog.update({ where: { id: previous.id }, data: state })
      : await tx.messageLog.create({ data: { companyId: job.companyId, storeId: job.storeId, orderId: job.orderId,
        channel, kind, idempotencyKey: key, ...state } });
    if (!enabled || !valid || !recipient) {
      await notifyMerchants(tx, job.companyId, job.orderId, "MESSAGE_FAILED", log.id);
      return { outcome: "FAILED" as const };
    }

    let tokenId: string | undefined, confirmationLink = "";
    if (kind !== "THANK_YOU") {
      const token = newToken();
      const now = new Date();
      const row = await tx.confirmationToken.create({ data: {
        companyId: job.companyId, orderId: job.orderId, tokenHash: digest(token), createdAt: now,
        expiresAt: new Date(now.getTime() + order.store.confirmationTtlMinutes * 60000),
      }, select: { id: true } });
      tokenId = row.id;
      const link = new URL("/confirmation", process.env.PUBLIC_BASE_URL || "http://localhost:3000");
      link.hash = token;
      confirmationLink = link.href;
    }
    const values = { confirmationLink, customerName: order.customer.name, reference: order.reference,
      storeName: order.store.name, codAmount: order.codAmount.toFixed(2) };
    const body = template?.body ?? defaultTemplateBodies[kind];
    return { id: log.id, tokenId, channel, recipient, recipientMasked, sender: order.store.senderName ?? order.store.name,
      subject: render(template?.subject ?? templateLabels[kind], values),
      text: render(kind === "THANK_YOU" || /\{\{\s*confirmationLink\s*\}\}/.test(body) ? body : body + "\n\n{{confirmationLink}}", values) };
  });
}

export async function sendOrderMessage(job: ClaimedJob, kind: MessageKind, channel: MessageChannel): Promise<Outcome> {
  const message = await reserve(job, kind, channel);
  if ("outcome" in message) return message.outcome ?? "FAILED";
  let providerReference: string;
  try {
    providerReference = message.channel === "SMS"
      ? sendSimulatedSms(message.id, { sender: message.sender, text: message.text, recipientMasked: message.recipientMasked })
      : await sendConfirmationEmail(message.recipient, message.subject, message.text, message.id);
  } catch (error) {
    const smtp = error as { code?: string; command?: string; responseCode?: number };
    const envelope = smtp.code === "EENVELOPE" && typeof smtp.responseCode === "number";
    const refused = envelope || (smtp.code === "ECONNECTION" && smtp.command === "CONN");
    const temporary = refused && (!envelope || (smtp.responseCode! >= 400 && smtp.responseCode! < 500));
    const retry = temporary && job.attempts < job.maxAttempts;
    await withCompany(job.companyId, async (tx) => {
      if (refused && message.tokenId) await tx.confirmationToken.update({ where: { id: message.tokenId }, data: { revokedAt: new Date() } });
      await tx.messageLog.update({ where: { id: message.id }, data: {
        status: refused ? "FAILED" : "UNCERTAIN",
        errorCode: retry ? "RETRYABLE_TRANSPORT" : refused ? "PROVIDER_REJECTED" : "DELIVERY_UNCERTAIN",
      } });
      if (!retry) await notifyMerchants(tx, job.companyId, job.orderId, "MESSAGE_FAILED", message.id);
    });
    if (retry) throw new RetryableJobError("RETRYABLE_TRANSPORT");
    return refused ? "FAILED" : "UNCERTAIN";
  }

  await withCompany(job.companyId, async (tx) => {
    const order = await lockOrder(tx, job.companyId, job.orderId);
    await tx.messageLog.update({ where: { id: message.id }, data: { status: "SENT", sentAt: new Date(), providerReference, errorCode: null } });
    if (kind === "CONFIRMATION" && order.confirmationStatus === "TO_PROCESS") {
      await transitionConfirmation(tx, job.companyId, job.orderId, "PENDING", {
        actorMembershipId: null, origin: "SYSTEM", note: "Demande de confirmation envoyée.",
      });
    }
  });
  return "SENT";
}

export async function processConfirmation(job: ClaimedJob) {
  if (typeof job.payload.resendOf === "string") {
    const id = job.payload.resendOf;
    const source = await withCompany(job.companyId, (tx) => tx.messageLog.findFirst({
      where: { id, companyId: job.companyId, orderId: job.orderId }, select: { channel: true, kind: true },
    }));
    const outcome = source ? await sendOrderMessage(job, source.kind, source.channel) : "SKIPPED";
    await withCompany(job.companyId, (tx) => tx.backgroundJob.updateMany({
      where: { id: job.id, status: "RUNNING", leaseExpiresAt: job.lease },
      data: {
        status: outcome === "SENT" ? "COMPLETED" : outcome === "SKIPPED" ? "CANCELLED" : "FAILED",
        leaseExpiresAt: null, completedAt: new Date(), lastErrorCode: outcome === "UNCERTAIN" ? "DELIVERY_UNCERTAIN"
          : outcome === "FAILED" ? "NO_CHANNEL_DELIVERED" : outcome === "SKIPPED" ? "ORDER_CHANGED" : null,
      },
    }));
    return;
  }
  const channels = Array.isArray(job.payload.channels)
    ? [...new Set(job.payload.channels.filter((channel): channel is MessageChannel => channel === "EMAIL" || channel === "SMS"))] : [];
  let retry: RetryableJobError | undefined;
  for (const channel of channels) {
    try { await sendOrderMessage(job, "CONFIRMATION", channel); } catch (error) {
      if (!(error instanceof RetryableJobError)) throw error;
      retry = error;
    }
  }
  if (retry) throw retry;
  await withCompany(job.companyId, async (tx) => {
    const sent = await tx.messageLog.count({ where: { companyId: job.companyId, orderId: job.orderId, kind: "CONFIRMATION", status: "SENT" } });
    const order = await tx.order.findUniqueOrThrow({ where: { id: job.orderId }, select: { confirmationStatus: true } });
    const closed = terminal.includes(order.confirmationStatus);
    await tx.backgroundJob.updateMany({
      where: { id: job.id, status: "RUNNING", leaseExpiresAt: job.lease }, data: {
        status: sent ? "COMPLETED" : closed ? "CANCELLED" : "FAILED", leaseExpiresAt: null,
        completedAt: new Date(), lastErrorCode: sent || closed ? null : "NO_CHANNEL_DELIVERED",
      },
    });
  });
}
