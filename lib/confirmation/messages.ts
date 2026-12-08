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

export async function sendConfirmationEmail(to: string, subject: string, text: string, id: string) {
  const result = await createMailTransport().sendMail({
    from: process.env.CONFIRMATION_FROM || process.env.SMTP_FROM || "SellFlow <confirmation@sellflow.example.test>",
    to, subject, text, messageId: `<${id}@sellflow.example.test>`,
  });
  return result.messageId;
}
