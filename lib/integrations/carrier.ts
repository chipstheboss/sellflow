import { carrierConfig } from "./config";
import { checkProvider, eventDate, object, providerFetch, ProviderError } from "./http";

export const carrierStatuses = ["SHIPPED", "IN_TRANSIT", "DELIVERED", "FAILED", "RETURNED"] as const;
export type CarrierStatus = (typeof carrierStatuses)[number];

export function carrierStatus(value: unknown): value is CarrierStatus {
  return carrierStatuses.some((status) => value === status);
}

export function carrierObservation(value: unknown) {
  const { clientReference, status, observedAt } = object(value);
  const date = eventDate(observedAt);
  if (typeof clientReference !== "string" || !/^SF-CARRIER-[a-f0-9]{32}$/.test(clientReference) || !carrierStatus(status) || !date) return null;
  return { clientReference, status, observedAt: date };
}

export type CarrierObservation = NonNullable<ReturnType<typeof carrierObservation>>;

function snapshot(value: unknown, key: string) {
  const parsed = carrierObservation(value);
  const tracking = object(value).trackingNumber;
  if (parsed?.clientReference !== key || typeof tracking !== "string" || !/^[^\u0000-\u001f\u007f]{1,100}$/.test(tracking.trim())) {
    throw new ProviderError("PROVIDER_RESPONSE_INVALID", true);
  }
  return { ...parsed, trackingNumber: tracking.trim() };
}

export type ShipmentSnapshot = ReturnType<typeof snapshot>;

export function simulatedShipment(key: string): ShipmentSnapshot {
  return { clientReference: key, status: "SHIPPED", observedAt: new Date().toISOString(), trackingNumber: "SIM-" + key.slice(-20) };
}

export async function lookupShipment(key: string) {
  const config = carrierConfig();
  if (!config) throw new ProviderError("INTEGRATION_UNAVAILABLE", false);
  const response = await providerFetch(new URL("shipments/" + encodeURIComponent(key), config.url), {
    headers: { Authorization: "Bearer " + config.token },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new ProviderError("CARRIER_LOOKUP_FAILED", true);
  return snapshot(await response.json(), key);
}

export async function createShipment(key: string, data: { name: string; phone: string; address: string; city: string; amount: string }) {
  const config = carrierConfig();
  if (!config) throw new ProviderError("INTEGRATION_UNAVAILABLE", false);
  const existing = await lookupShipment(key);
  if (existing) return existing;
  const response = await providerFetch(new URL("shipments", config.url), {
    method: "POST",
    headers: { Authorization: "Bearer " + config.token, "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify({ clientReference: key, ...data, currency: "MAD" }),
  });
  if (response.status === 409) throw new ProviderError("CARRIER_RECONCILIATION_PENDING", true);
  // Only validation and authorization responses are definite rejections of creation.
  if ([400, 401, 403, 422].includes(response.status)) checkProvider(response);
  if (!response.ok) throw new ProviderError("CARRIER_CREATION_UNCERTAIN", true);
  return snapshot(await response.json(), key);
}
