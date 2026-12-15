import { canDeliver, deliveryLabels, type Delivery } from "./rules";

export const finalDelivery = (status: Delivery) => status === "DELIVERED" || status === "RETURNED";

export function deliveryTargets(from: Delivery, correction = false) {
  return (Object.keys(deliveryLabels) as Delivery[]).filter((to) =>
    correction ? finalDelivery(from) && to !== from && to !== "NOT_SHIPPED" : canDeliver(from, to),
  );
}

export function driverDeliveryTargets(from: Delivery): Delivery[] {
  return deliveryTargets(from).filter((status) => status === "IN_TRANSIT" || status === "DELIVERED" || status === "FAILED");
}

export function trackingUrl(template: string | null, number: string, website: string | null) {
  function safe(value: string) {
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch { return null; }
  }
  if (template && template.split("{trackingNumber}").length === 2) {
    const marker = "SELLFLOWTRACKINGMARKER";
    const sample = safe(template.replace("{trackingNumber}", marker));
    if (sample && new URL(sample).hostname.toLowerCase().includes(marker.toLowerCase()) === false) {
      const url = safe(template.replace("{trackingNumber}", encodeURIComponent(number)));
      if (url) return { url, tracking: true };
    }
  }
  const url = website && safe(website);
  return url ? { url, tracking: false } : null;
}

export function carrierCsv(rows: string[][]) {
  const header = ["Référence", "Nom", "Téléphone", "Adresse", "Ville", "Montant COD (MAD)"];
  return spreadsheetCsv(header, rows);
}

export function spreadsheetCsv(header: string[], rows: string[][]) {
  const cell = (value: string) => {
    const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return "\uFEFF" + [header, ...rows].map((row) => row.map(cell).join(";")).join("\r\n") + "\r\n";
}
