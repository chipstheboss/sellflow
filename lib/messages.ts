import type { MessageKind, MessageStatus } from "@prisma/client";

export const messageKinds: Record<MessageKind, string> = {
  CONFIRMATION: "Confirmation", REMINDER: "Relance", THANK_YOU: "Remerciement",
};
export const messageStatuses: Record<MessageStatus, string> = {
  QUEUED: "En attente", SENT: "Envoyé", FAILED: "Échec", UNCERTAIN: "Résultat incertain",
};
export const messageChannels = { SMS: "SMS", EMAIL: "E-mail", WHATSAPP: "WhatsApp" };

const externalStatuses: Record<string, string> = {
  sent: "Accepté par WhatsApp", failed: "Échec WhatsApp", delivered: "Distribué", read: "Lu",
};

export function externalMessageStatus(value: string | null) {
  return value && Object.hasOwn(externalStatuses, value) ? externalStatuses[value] : null;
}
export const messageErrors: Record<string, string> = {
  RECIPIENT_UNAVAILABLE: "Destinataire absent ou invalide",
  SEND_IN_PROGRESS: "Envoi commencé, résultat non confirmé",
  PROVIDER_REJECTED: "Envoi refusé par le fournisseur",
  DELIVERY_UNCERTAIN: "Résultat du fournisseur inconnu",
  RETRYABLE_TRANSPORT: "Échec temporaire du transport",
  CHANNEL_DISABLED: "Canal désactivé pour cette boutique",
};
export const notificationLabels = {
  ORDER_CONFIRMED: "Commande confirmée", ORDER_CANCELLED: "Commande annulée",
  ORDER_NO_ANSWER: "Commande sans réponse", MESSAGE_FAILED: "Envoi en échec ou incertain",
};

export const resendKey = (messageId: string) => `manual-resend:${messageId}`;

export function eligibleMessage(kind: MessageKind, confirmation: string, delivery: string) {
  if (kind === "THANK_YOU") return delivery === "DELIVERED";
  if (kind === "REMINDER") return confirmation === "PENDING";
  return confirmation === "TO_PROCESS" || confirmation === "PENDING";
}
