import { OrderInputError, parisDay } from "./orders/rules";
import { financialDate } from "./finance";

export const dashboardPeriods = { today: "Aujourd’hui", week: "7 jours", month: "30 jours", custom: "Période personnalisée" };
type Period = keyof typeof dashboardPeriods;

function shiftDay(day: string, offset: number) {
  const utc = new Date(day + "T00:00:00.000Z");
  utc.setUTCDate(utc.getUTCDate() + offset);
  return utc.toISOString().slice(0, 10);
}

export function dashboardWindow(filters: Record<string, string | undefined>, now = new Date()) {
  const today = financialDate(now);
  const selected = filters.period ?? "month";
  if (!Object.hasOwn(dashboardPeriods, selected)) throw new OrderInputError("Période inconnue.");
  const period = selected as Period;
  const from = period === "custom" ? filters.from || "" : shiftDay(today, period === "today" ? 0 : period === "week" ? -6 : -29);
  const to = period === "custom" ? filters.to || "" : today;
  const start = parisDay(from);
  const end = parisDay(to, true);
  if (from > to) throw new OrderInputError("La date de début doit précéder ou coïncider avec la date de fin.");
  return { period, from, to, today, start, end, store: filters.store || "" };
}

export function precedingDashboardPeriod(from: string, to: string) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  // Keep the previous range within the four-digit calendar supported by the filters.
  if (Date.parse(from) - days * 86400000 < Date.parse("0001-01-01")) return null;
  return { from: shiftDay(from, -days), to: shiftDay(from, -1) };
}

export function percentage(numerator: number, denominator: number) {
  return denominator === 0 ? null : (numerator / denominator) * 100;
}

export const dashboardMetrics = [
  { key: "received", label: "Commandes reçues", group: "Commandes", filters: {} },
  { key: "confirmed", label: "Confirmées", group: "Commandes", filters: { confirmation: "CONFIRMED" } },
  { key: "cancelled", label: "Annulées", group: "Commandes", filters: { confirmation: "CANCELLED" } },
  { key: "noAnswer", label: "Sans réponse", group: "Commandes", filters: { confirmation: "NO_ANSWER" } },
  { key: "shipped", label: "Expédiées", group: "Livraison", filters: { shipped: "1" } },
  { key: "delivered", label: "Livrées", group: "Livraison", filters: { delivery: "DELIVERED" } },
  { key: "confirmationRate", label: "Taux de confirmation", group: "Livraison", filters: {}, note: "Confirmées / reçues" },
  { key: "deliveryRate", label: "Taux de livraison", group: "Livraison", filters: { shipped: "1" }, note: "Livrées / expédiées" },
  { key: "revenue", label: "CA des commandes livrées", group: "Finances", filters: { measure: "revenue" } },
  { key: "collected", label: "Montant encaissé", group: "Finances", filters: { measure: "collected" } },
  { key: "paidOut", label: "Montant reversé", group: "Finances", filters: { measure: "paidOut" } },
  { key: "remaining", label: "Solde à recevoir", group: "Finances", filters: { measure: "remaining" } },
] as const;

export function drilldown(home: string, scope: { from: string; to: string; store: string }, metric: (typeof dashboardMetrics)[number]) {
  const path = metric.group === "Finances" ? "finances" : "commandes";
  const query = new URLSearchParams({ from: scope.from, to: scope.to, ...metric.filters });
  if (scope.store) query.set("store", scope.store);
  return `${home}/${path}?${query}`;
}

export function dailySeries<T extends { day: string }>(from: string, to: string, rows: T[], empty: (day: string) => T) {
  // Dense short windows make gaps legible. Preserve observed days on long ranges.
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  if (days > 366) return rows;
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return Array.from({ length: days }, (_, index) => {
    const day = shiftDay(from, index);
    return byDay.get(day) ?? empty(day);
  });
}
