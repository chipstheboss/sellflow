import { money, OrderInputError, parisDay } from "./orders/rules";

export const financialLabels = {
  NOT_COLLECTED: "Non encaissé",
  COLLECTED: "Encaissé",
  PARTIALLY_PAID_OUT: "Partiellement reversé",
  PAID_OUT: "Totalement reversé",
};

export const financialMeasures = {
  revenue: "Chiffre d’affaires des commandes livrées",
  collected: "Commandes encaissées",
  paidOut: "Commandes avec reversement",
  remaining: "Commandes avec un solde à recevoir",
};

const parisCalendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", dateStyle: "short" });
export const financialDate = (date: Date) => parisCalendar.format(date);

export function financialAmount(value: unknown) {
  return money(value, "Le montant", true);
}

export function operationDate(value: unknown, today = financialDate(new Date())) {
  if (typeof value !== "string" || value > today) throw new OrderInputError("La date de l’opération doit être valide et ne peut pas être future.");
  return parisDay(value);
}

export function payoutReference(value: unknown) {
  const reference = typeof value === "string" ? value.trim() : "";
  if (!reference || reference.length > 120 || /[\u0000-\u001f\u007f]/.test(reference)) {
    throw new OrderInputError("La référence du reversement doit contenir entre 1 et 120 caractères valides.");
  }
  return reference;
}
