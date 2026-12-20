export const confirmationLabels = {
  TO_PROCESS: "À traiter", PENDING: "En attente", CONFIRMED: "Confirmée", CANCELLED: "Annulée", NO_ANSWER: "Sans réponse",
};
export const deliveryLabels = {
  NOT_SHIPPED: "Non expédiée", SHIPPED: "Expédiée", IN_TRANSIT: "En transit", DELIVERED: "Livrée", FAILED: "Échec", RETURNED: "Retournée",
};
export const codLabels = {
  NOT_COLLECTED: "Non collecté", COLLECTED: "Collecté", PARTIALLY_PAID_OUT: "Partiellement reversé", PAID_OUT: "Reversé",
};
export type Confirmation = keyof typeof confirmationLabels;
export type Delivery = keyof typeof deliveryLabels;
export type Cod = keyof typeof codLabels;

const confirmationTransitions: Record<Confirmation, Confirmation[]> = {
  TO_PROCESS: ["PENDING", "CONFIRMED", "CANCELLED"], PENDING: ["CONFIRMED", "CANCELLED", "NO_ANSWER"],
  CONFIRMED: [], CANCELLED: [], NO_ANSWER: [],
};
const deliveryTransitions: Record<Delivery, Delivery[]> = {
  NOT_SHIPPED: ["SHIPPED"], SHIPPED: ["IN_TRANSIT", "DELIVERED", "FAILED"], IN_TRANSIT: ["DELIVERED", "FAILED"],
  FAILED: ["IN_TRANSIT", "RETURNED"], DELIVERED: [], RETURNED: [],
};

export const canConfirm = (from: Confirmation, to: Confirmation) => confirmationTransitions[from].includes(to);
export const canDeliver = (from: Delivery, to: Delivery) => deliveryTransitions[from].includes(to);

export function normalizedPhone(value: string) {
  return value.replace(/[\s().-]/g, "");
}

export class OrderInputError extends Error {}

function field(value: unknown, label: string, min: number, max: number) {
  if (value == null && min === 0) return "";
  if (typeof value !== "string" || value.includes("\u0000") || value.trim().length < min || value.trim().length > max) {
    throw new OrderInputError(`${label} doit contenir entre ${min} et ${max} caractères.`);
  }
  return value.trim();
}

export function money(value: unknown, label: string, positive: boolean) {
  if (typeof value !== "string" || !/^\d{1,12}(?:[.,]\d{1,2})?$/.test(value.trim())) {
    throw new OrderInputError(`${label} doit être un montant en MAD à deux décimales maximum.`);
  }
  const [integer, fraction = ""] = value.trim().replace(",", ".").split(".");
  const normalized = `${BigInt(integer)}.${fraction.padEnd(2, "0")}`;
  if (positive && normalized === "0.00") throw new OrderInputError(`${label} doit être positif.`);
  return normalized;
}

export function orderInput(body: Record<string, unknown>) {
  const phone = normalizedPhone(field(body.phone, "Téléphone", 8, 35));
  if (!/^\+?\d{8,15}$/.test(phone) || /^\+?0+$/.test(phone)) throw new OrderInputError("Téléphone invalide.");
  const email = field(body.email, "E-mail", 0, 254).toLowerCase();
  if (email && !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email)) throw new OrderInputError("E-mail invalide.");
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) {
    throw new OrderInputError("Ajoutez entre 1 et 50 lignes de produits.");
  }
  const items = body.items.map((item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new OrderInputError("Ligne de produit invalide.");
    const row = item as Record<string, unknown>;
    const quantity = typeof row.quantity === "string" && /^\d{1,6}$/.test(row.quantity) ? Number(row.quantity) : row.quantity;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > 999999) {
      throw new OrderInputError("La quantité doit être un entier positif (999 999 maximum).");
    }
    return { label: field(row.label, "Produit", 1, 160), quantity, unitPrice: money(row.unitPrice, "Prix unitaire", false) };
  });
  return {
    customer: { name: field(body.name, "Nom du client", 2, 120), phone, email: email || null },
    shippingAddress: field(body.address, "Adresse", 3, 240),
    shippingCity: field(body.city, "Ville", 2, 100),
    externalReference: field(body.externalReference, "Référence externe", 0, 120) || null,
    internalNote: field(body.internalNote, "Note interne", 0, 2000) || null,
    codAmount: money(body.codAmount, "Montant COD", true),
    items,
  };
}

const offsets = new Intl.DateTimeFormat("en", { timeZone: "Europe/Paris", timeZoneName: "longOffset" });

export function parisDay(value: string, end = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new OrderInputError("Date invalide.");
  const utc = new Date(value + "T00:00:00.000Z");
  if (!Number.isFinite(+utc) || utc.toISOString().slice(0, 10) !== value) throw new OrderInputError("Date invalide.");
  if (end) utc.setUTCDate(utc.getUTCDate() + 1);
  const zone = offsets.formatToParts(utc).find((part) => part.type === "timeZoneName")?.value.replace("GMT", "") || "+00:00";
  return new Date(utc.toISOString().slice(0, 10) + "T00:00:00" + zone);
}
