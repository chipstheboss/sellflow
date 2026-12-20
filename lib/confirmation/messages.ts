import { createMailTransport } from "../mail";

export type SmsPreview = { recipientMasked: string; sender: string; text: string };
const inbox = new Map<string, { preview: SmsPreview; expires: number }>();

export function smsPreview(id: string) {
  const message = inbox.get(id);
  if (!message) return null;
  if (message.expires <= Date.now()) { inbox.delete(id); return null; }
  return message.preview;
}

export function sendSimulatedSms(id: string, preview: SmsPreview) {
  for (const [key, value] of inbox) {
    if (value.expires <= Date.now()) inbox.delete(key);
  }
  while (inbox.size >= 200) {
    const oldest = inbox.keys().next().value;
    if (oldest) inbox.delete(oldest);
  }
  inbox.set(id, { preview, expires: Date.now() + 30 * 60 * 1000 });
  return `sms-simulated-${id}`;
}

export function confirmationEmailContent(store: string, reference: string, amount: string, link: string) {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(link).hostname);
  return {
    subject: `${store.replace(/[\r\n]+/g, " ")} — Commande ${reference.slice(-8)} à confirmer`,
    text: [
      "Bonjour,",
      `Vous avez passé une commande auprès de ${store} sur SellFlow.\nRéférence : ${reference}\nMontant à payer à la livraison : ${amount} MAD`,
      "Pour vérifier les articles et confirmer ou annuler votre commande, ouvrez ce lien" +
        (local ? " sur le PC où SellFlow est lancé" : "") + " :\n" + link,
      "Aucun paiement en ligne ne vous sera demandé. Si vous n’avez pas passé cette commande, vous pouvez ignorer ce message.",
      "SellFlow",
    ].join("\n\n"),
  };
}

export async function sendConfirmationEmail(to: string, subject: string, text: string) {
  const result = await createMailTransport().sendMail({
    from: process.env.CONFIRMATION_FROM || process.env.SMTP_FROM || "SellFlow <confirmation@sellflow.example.test>",
    to, subject, text,
  });
  return result.messageId;
}
