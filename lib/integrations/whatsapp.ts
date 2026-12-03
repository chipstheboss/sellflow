import type { MessageKind } from "@prisma/client";
import { whatsappConfig } from "./config";
import { checkProvider, externalId, list, object, providerFetch, ProviderError } from "./http";

export const whatsappStatuses = {
  sent: "Accepté par WhatsApp", failed: "Échec WhatsApp", delivered: "Distribué", read: "Lu",
};
export type WhatsappStatus = keyof typeof whatsappStatuses;
const progression: Record<WhatsappStatus, number> = { sent: 0, failed: 1, delivered: 2, read: 3 };

export function whatsappStatus(value: unknown): value is WhatsappStatus {
  return typeof value === "string" && Object.hasOwn(whatsappStatuses, value);
}

export function acceptsWhatsappStatus(current: string | null, next: WhatsappStatus) {
  return !whatsappStatus(current) || progression[next] > progression[current];
}

export function whatsappUpdates(payload: unknown, phoneId: string) {
  const updates: { reference: string; status: WhatsappStatus; observedAt: string }[] = [];
  for (const entry of list(object(payload).entry)) {
    for (const change of list(object(entry).changes)) {
      const value = object(object(change).value);
      if (object(change).field !== "messages" || object(value.metadata).phone_number_id !== phoneId) continue;
      for (const update of list(value.statuses)) {
        const { id, status, timestamp } = object(update);
        const reference = externalId(id);
        if (!reference || !whatsappStatus(status) || typeof timestamp !== "string" || !/^\d{10}$/.test(timestamp)) continue;
        const date = new Date(Number(timestamp) * 1000);
        if (+date > Date.now() + 300000) continue;
        updates.push({ reference, status, observedAt: date.toISOString() });
      }
    }
  }
  return updates;
}

export async function sendWhatsapp(recipient: string, kind: MessageKind, confirmationLink: string) {
  const config = whatsappConfig();
  const template = kind === "CONFIRMATION" ? config?.confirmation : kind === "REMINDER" ? config?.reminder : config?.thankYou;
  if (!config || !template || !/^\+[1-9]\d{7,14}$/.test(recipient)) throw new ProviderError("PROVIDER_REJECTED", false);
  const link = confirmationLink ? new URL(confirmationLink) : null;
  if (kind !== "THANK_YOU" && (link?.protocol !== "https:" || !link.hash)) throw new ProviderError("PROVIDER_REJECTED", false);
  const response = await providerFetch("https://graph.facebook.com/" + config.version + "/" + config.phoneId + "/messages", {
    method: "POST",
    headers: { Authorization: "Bearer " + config.accessToken, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", to: recipient.slice(1), type: "template",
      template: {
        name: template, language: { code: config.language },
        components: link ? [{ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: link.hash.slice(1) }] }] : [],
      },
    }),
  });
  checkProvider(response);
  const result = object(await response.json());
  const reference = externalId(object(list(result.messages)[0]).id);
  if (!reference) throw new ProviderError("PROVIDER_RESPONSE_INVALID", true);
  return reference;
}
