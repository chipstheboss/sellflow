import type { MessageChannel } from "@prisma/client";
import { AccessError } from "@/lib/auth/access";
import { templateChannels, templateKinds, templateVariables, type TemplateChannel, type TemplateKind } from "@/lib/management/config";

export function textField(value: unknown, label: string, min: number, max: number) {
  const result = typeof value === "string" ? value.trim() : "";
  if (result.length < min || result.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(result)) {
    throw new AccessError(400, `${label} doit contenir entre ${min} et ${max} caractères.`);
  }
  return result;
}

function optionalText(value: unknown, label: string, max: number) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw new AccessError(400, `${label} invalide.`);
  return textField(value, label, 0, max) || null;
}

function httpUrl(value: string, label: string) {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error();
    return url;
  } catch {
    throw new AccessError(400, `${label} doit être une URL HTTP ou HTTPS valide.`);
  }
}

function logo(value: unknown) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw new AccessError(400, "Logo invalide.");
  if (!value.startsWith("data:")) {
    const url = optionalText(value, "Logo", 2048);
    return url ? httpUrl(url, "Le logo").href : null;
  }
  const match = value.length <= 350000 && /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (match) {
    const data = Buffer.from(match[2], "base64");
    const signatures = {
      png: data.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
      jpeg: data.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")),
      gif: /^GIF8[79]a$/.test(data.subarray(0, 6).toString("ascii")),
      webp: data.subarray(0, 4).toString() === "RIFF" && data.subarray(8, 12).toString() === "WEBP",
    };
    if (data.length <= 256 * 1024 && signatures[match[1] as keyof typeof signatures]) return value;
  }
  throw new AccessError(400, "Choisissez un logo PNG, JPEG, GIF ou WebP de 256 Kio maximum.");
}

export function parseStore(body: Record<string, unknown>) {
  const contactEmail = textField(body.contactEmail, "L’adresse e-mail", 3, 254).toLowerCase();
  if (!/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(contactEmail)) throw new AccessError(400, "Adresse e-mail invalide.");
  const contactPhone = textField(body.contactPhone, "Le téléphone", 8, 30).replace(/[\s().-]/g, "");
  if (!/^\+?\d{8,15}$/.test(contactPhone)) throw new AccessError(400, "Numéro de téléphone invalide.");
  const channels = body.confirmationChannels;
  if (!Array.isArray(channels) || !channels.length || channels.length > 3 ||
      channels.some((channel) => channel !== "WHATSAPP" && !templateChannels.includes(channel))) {
    throw new AccessError(400, "Sélectionnez au moins un canal de confirmation valide.");
  }
  return {
    name: textField(body.name, "Le nom de la boutique", 2, 100),
    address: textField(body.address, "L’adresse", 3, 240),
    city: textField(body.city, "La ville", 2, 100),
    contactEmail,
    contactPhone,
    logoUrl: logo(body.logoUrl),
    senderName: optionalText(body.senderName, "Le nom d’expéditeur", 60),
    confirmationChannels: [...new Set<MessageChannel>(channels)],
  };
}

export function parseCarrier(body: Record<string, unknown>) {
  const website = optionalText(body.websiteUrl, "Le site web", 2048);
  const trackingUrlTemplate = optionalText(body.trackingUrlTemplate, "L’URL de suivi", 2048);
  if (trackingUrlTemplate) {
    const marker = "SELLFLOWTRACKINGPLACEHOLDER";
    if (trackingUrlTemplate.split("{trackingNumber}").length !== 2 ||
        /[{}]/.test(trackingUrlTemplate.replace("{trackingNumber}", ""))) {
      throw new AccessError(400, "L’URL de suivi doit contenir une variable {trackingNumber}.");
    }
    const tracking = httpUrl(trackingUrlTemplate.replace("{trackingNumber}", marker), "L’URL de suivi");
    if (!`${tracking.pathname}${tracking.search}${tracking.hash}`.includes(marker)) {
      throw new AccessError(400, "Placez {trackingNumber} après le nom de domaine.");
    }
  }
  return {
    name: textField(body.name, "Le nom du transporteur", 2, 100),
    websiteUrl: website ? httpUrl(website, "Le site web").href : null,
    trackingUrlTemplate,
    notes: optionalText(body.notes, "Les notes", 500),
    active: body.active === undefined ? true : booleanField(body.active),
  };
}

export function booleanField(value: unknown) {
  if (typeof value !== "boolean") throw new AccessError(400, "Statut invalide.");
  return value;
}

function checkVariables(text: string, allowed: readonly string[]) {
  const rest = text.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (_, variable: string) => {
    if (!allowed.includes(variable)) throw new AccessError(400, `Variable inconnue dans le modèle : ${variable}.`);
    return "";
  });
  if (/\{\{|\}\}/.test(rest)) throw new AccessError(400, "Variable mal formée dans le modèle.");
}

export function parseTemplate(channel: string, kind: string, body: Record<string, unknown>) {
  if (!templateChannels.includes(channel as TemplateChannel) || !templateKinds.includes(kind as TemplateKind)) {
    throw new AccessError(404, "Modèle introuvable.");
  }
  const subject = channel === "EMAIL" ? textField(body.subject, "L’objet", 2, 140) : null;
  const content = textField(body.body, "Le message", 2, channel === "SMS" ? 600 : 5000);
  const needsLink = kind !== "THANK_YOU";
  checkVariables(content, needsLink ? [...templateVariables, "confirmationLink"] : templateVariables);
  if (subject) {
    if (/[\r\n]/.test(subject)) throw new AccessError(400, "L’objet doit tenir sur une ligne.");
    checkVariables(subject, templateVariables);
  }
  if (needsLink && !/\{\{\s*confirmationLink\s*\}\}/.test(content)) {
    throw new AccessError(400, "Ajoutez {{confirmationLink}} au message.");
  }
  return {
    channel: channel as TemplateChannel, kind: kind as TemplateKind, subject,
    body: content.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, "{{$1}}"),
  };
}
