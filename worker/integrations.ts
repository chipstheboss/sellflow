import type { Prisma } from "@prisma/client";
import { AccessError } from "../lib/auth/access";
import { retryDelay } from "../lib/automation/config";
import { available, carrierBinding, integrationMode } from "../lib/integrations/config";
import { carrierObservation, createShipment, lookupShipment, simulatedShipment, type CarrierObservation, type ShipmentSnapshot } from "../lib/integrations/carrier";
import { externalId, object, ProviderError } from "../lib/integrations/http";
import { fetchShopifyOrder, shopifyOrderId, simulatedShopifyOrder } from "../lib/integrations/shopify";
import { acceptsWhatsappStatus, whatsappStatus } from "../lib/integrations/whatsapp";
import { lockOrder, insertOrder, lockReference, parseOrder, transitionDelivery } from "../services/orders";
import { carrierRequest } from "../services/integration-jobs";
import { notifyMerchants } from "../services/notification-events";
import { validShippingDetails } from "../services/shipping-eligibility";
import { withCompany } from "../repositories/database";
import type { JobPointer } from "./jobs";

async function claimIntegration({ companyId, id }: JobPointer) {
  return withCompany(companyId, async (tx) => {
    const [locked] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM public."BackgroundJob" WHERE id = ${id} AND "companyId" = ${companyId} AND type = 'INTEGRATION' FOR UPDATE`;
    if (!locked) return null;
    const job = await tx.backgroundJob.findUniqueOrThrow({ where: { id } });
    const now = new Date();
    const waiting = job.status === "PENDING" || job.status === "PUBLISHED";
    const abandoned = job.status === "RUNNING" && job.leaseExpiresAt && job.leaseExpiresAt <= now;
    if (job.runAt > now || (!waiting && !abandoned)) return null;
    if (job.attempts >= job.maxAttempts) {
      await tx.backgroundJob.update({ where: { id }, data: {
        status: "FAILED", leaseExpiresAt: null, completedAt: now, lastErrorCode: job.lastErrorCode ?? "ATTEMPTS_EXHAUSTED",
      } });
      return null;
    }
    const lease = new Date(now.getTime() + 120000);
    await tx.backgroundJob.update({ where: { id }, data: { status: "RUNNING", leaseExpiresAt: lease, attempts: { increment: 1 } } });
    const payload = object(job.payload);
    return {
      id, companyId, storeId: job.storeId, orderId: job.orderId, lease, action: payload.action,
      mode: payload.mode, data: object(payload.data), attempts: job.attempts + 1, maxAttempts: job.maxAttempts,
    };
  });
}
type IntegrationJob = NonNullable<Awaited<ReturnType<typeof claimIntegration>>>;
type Outcome = { status: "COMPLETED" | "CANCELLED"; code?: string };
type Apply = (tx: Prisma.TransactionClient) => Promise<Outcome>;
const completed: Outcome = { status: "COMPLETED" };
const skipped = (code: string): Outcome => ({ status: "CANCELLED", code });

async function applyCarrierStatus(tx: Prisma.TransactionClient, job: IntegrationJob, observation: CarrierObservation) {
  const found = await tx.shipment.findUnique({
    where: { companyId_storeId_integrationKey: { companyId: job.companyId, storeId: job.storeId, integrationKey: observation.clientReference } },
    select: { orderId: true },
  });
  if (!found) throw new ProviderError("SHIPMENT_NOT_LINKED", true);
  const order = await lockOrder(tx, job.companyId, found.orderId);
  const shipment = await tx.shipment.findUniqueOrThrow({
    where: { companyId_orderId: { companyId: job.companyId, orderId: found.orderId } },
    select: { id: true, providerObservedAt: true },
  });
  const initial = await carrierRequest(tx, job.companyId, found.orderId);
  const provider = object(initial?.payload);
  if (provider.mode !== job.mode || (job.mode === "live" && object(provider.data).binding !== carrierBinding())) {
    return skipped("INTEGRATION_SCOPE_CHANGED");
  }
  const observedAt = new Date(observation.observedAt);
  if ((shipment.providerObservedAt && shipment.providerObservedAt >= observedAt) || ["DELIVERED", "RETURNED"].includes(order.deliveryStatus)) {
    return skipped("CARRIER_EVENT_OBSOLETE");
  }
  const actor = { actorMembershipId: null, origin: "SYSTEM" as const, note: "Statut reçu du transporteur intégré." };
  const status = observation.status;
  const current = order.deliveryStatus;
  if (status === "SHIPPED" && current !== "SHIPPED") return skipped("CARRIER_EVENT_OBSOLETE");
  if (status === "RETURNED" && (current === "SHIPPED" || current === "IN_TRANSIT")) {
    await transitionDelivery(tx, job.companyId, order.id, "FAILED", actor);
  }
  if (status === "DELIVERED" && current === "FAILED") {
    await transitionDelivery(tx, job.companyId, order.id, "IN_TRANSIT", actor);
  }
  if (status !== current) await transitionDelivery(tx, job.companyId, order.id, status, actor);
  await tx.shipment.update({ where: { id: shipment.id }, data: { providerObservedAt: observedAt } });
  return completed;
}

async function applyCreatedShipment(tx: Prisma.TransactionClient, job: IntegrationJob, orderId: string, carrierId: string, result: ShipmentSnapshot) {
  const order = await lockOrder(tx, job.companyId, orderId);
  if (order.shipment) return skipped("ORDER_ALREADY_SHIPPED");
  if (order.deliveryStatus !== "NOT_SHIPPED" || order.confirmationStatus !== "CONFIRMED") {
    throw new ProviderError("CARRIER_RECONCILIATION_PENDING", true);
  }
  await tx.shipment.create({ data: {
    companyId: job.companyId, storeId: job.storeId, orderId, carrierId,
    trackingNumber: result.trackingNumber, integrationKey: result.clientReference, shippedAt: new Date(result.observedAt),
  } });
  await transitionDelivery(tx, job.companyId, orderId, "SHIPPED", {
    origin: "SYSTEM", actorMembershipId: null, note: "Colis créé par le transporteur intégré.",
  });
  return applyCarrierStatus(tx, job, result);
}

async function prepare(job: IntegrationJob): Promise<Apply> {
  const scope = { companyId: job.companyId, storeId: job.storeId };
  const provider = job.action === "SHOPIFY_ORDER" ? "shopify" : job.action === "WHATSAPP_STATUS" ? "whatsapp" : "carrier";
  if (job.mode !== integrationMode() || !available(provider, scope)) throw new ProviderError("INTEGRATION_UNAVAILABLE", false);
  if (job.action === "SHOPIFY_ORDER") {
    const id = shopifyOrderId(job.data.id);
    if (!id) throw new ProviderError("PAYLOAD_INVALID", false);
    const input = job.mode === "simulated" ? simulatedShopifyOrder(id) : await fetchShopifyOrder(id);
    if (!input) return async () => skipped("SHOPIFY_ORDER_OUT_OF_SCOPE");
    return async (tx) => {
      let parsed;
      try { parsed = parseOrder(input); } catch (error) {
        if (!(error instanceof AccessError)) throw error;
        return skipped("SHOPIFY_ORDER_INVALID");
      }
      await lockReference(tx, job.companyId, job.storeId, parsed.externalReference);
      const exists = await tx.order.findFirst({
        where: { companyId: job.companyId, storeId: job.storeId, externalReference: parsed.externalReference }, select: { id: true },
      });
      if (exists) return skipped("SHOPIFY_ORDER_ALREADY_IMPORTED");
      await insertOrder(tx, { company: { id: job.companyId }, membership: null }, job.storeId, parsed, "SHOPIFY");
      return completed;
    };
  }
  if (job.action === "WHATSAPP_STATUS") {
    const { reference, status, observedAt } = job.data;
    if (typeof reference !== "string" || !externalId(reference) || !whatsappStatus(status) || typeof observedAt !== "string"
      || !Number.isFinite(+new Date(observedAt))) throw new ProviderError("PAYLOAD_INVALID", false);
    return async (tx) => {
      const [row] = await tx.$queryRaw<{ id: string; orderId: string; providerStatus: string | null; providerObservedAt: Date | null }[]>`
        SELECT id, "orderId", "providerStatus", "providerObservedAt" FROM public."MessageLog" WHERE "companyId" = ${job.companyId}
        AND "storeId" = ${job.storeId} AND channel = 'WHATSAPP' AND "providerReference" = ${reference} FOR UPDATE`;
      if (!row) throw new ProviderError("MESSAGE_NOT_LINKED", true);
      const at = new Date(observedAt);
      if ((row.providerObservedAt && row.providerObservedAt > at) || !acceptsWhatsappStatus(row.providerStatus, status)) {
        return skipped("WHATSAPP_EVENT_OBSOLETE");
      }
      await tx.messageLog.update({ where: { id: row.id }, data: {
        providerStatus: status, providerObservedAt: at, status: status === "failed" ? "FAILED" : "SENT",
        errorCode: status === "failed" ? "PROVIDER_REJECTED" : null,
      } });
      if (status === "failed") await notifyMerchants(tx, job.companyId, row.orderId, "MESSAGE_FAILED", row.id);
      return completed;
    };
  }
  const { clientReference, carrierId } = job.data;
  if (typeof clientReference !== "string" || !/^SF-CARRIER-[a-f0-9]{32}$/.test(clientReference)) throw new ProviderError("PAYLOAD_INVALID", false);
  if (job.action === "CARRIER_STATUS") {
    const observation = carrierObservation(job.data);
    if (!observation) throw new ProviderError("PAYLOAD_INVALID", false);
    return (tx) => applyCarrierStatus(tx, job, observation);
  }
  if (job.mode === "live" && job.data.binding !== carrierBinding()) throw new ProviderError("INTEGRATION_SCOPE_CHANGED", false);
  if (job.action === "CARRIER_SYNC") {
    const result = await lookupShipment(clientReference);
    if (!result) throw new ProviderError("SHIPMENT_NOT_LINKED", true);
    return (tx) => applyCarrierStatus(tx, job, result);
  }
  const orderId = job.orderId;
  if (job.action !== "CARRIER_CREATE" || !orderId || typeof carrierId !== "string") throw new ProviderError("PAYLOAD_INVALID", false);
  const order = await withCompany(job.companyId, async (tx) => {
    const locked = await lockOrder(tx, job.companyId, orderId);
    if (locked.storeId !== job.storeId || locked.shipment || locked.deliveryStatus !== "NOT_SHIPPED"
      || locked.confirmationStatus !== "CONFIRMED" || !await validShippingDetails(tx, job.companyId, orderId)) return null;
    return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { customer: true } });
  });
  if (!order) return async () => skipped("ORDER_CHANGED");
  const result = job.mode === "simulated" ? simulatedShipment(clientReference) : await createShipment(clientReference, {
    name: order.customer.name, phone: order.customer.phone, address: order.shippingAddress, city: order.shippingCity, amount: order.codAmount.toFixed(2),
  });
  return (tx) => applyCreatedShipment(tx, job, orderId, carrierId, result);
}

export async function processIntegration(pointer: JobPointer) {
  const job = await claimIntegration(pointer);
  if (!job) return;
  try {
    const storeIsActive = await withCompany(job.companyId, (tx) => tx.store.count({
      where: { id: job.storeId, companyId: job.companyId, active: true },
    }));
    const apply = storeIsActive ? await prepare(job) : async () => skipped("STORE_INACTIVE");
    await withCompany(job.companyId, async (tx) => {
      const [store] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM public."Store" WHERE id = ${job.storeId} AND "companyId" = ${job.companyId} AND active FOR SHARE`;
      if (store && !await tx.backgroundJob.findFirst({
        where: { id: job.id, status: "RUNNING", leaseExpiresAt: job.lease }, select: { id: true },
      })) return;
      const outcome = store ? await apply(tx) : skipped("STORE_INACTIVE");
      const changed = await tx.backgroundJob.updateMany({
        where: { id: job.id, status: "RUNNING", leaseExpiresAt: job.lease },
        data: { status: outcome.status, completedAt: new Date(), leaseExpiresAt: null, lastErrorCode: outcome.code ?? null },
      });
      if (!changed.count) throw new ProviderError("LEASE_LOST", true);
    });
  } catch (error) {
    const retry = (!(error instanceof ProviderError) || error.retryable) && job.attempts < job.maxAttempts;
    const code = error instanceof ProviderError ? error.code : "INTEGRATION_EXECUTION_ERROR";
    const now = new Date();
    await withCompany(job.companyId, (tx) => tx.backgroundJob.updateMany({
      where: { id: job.id, status: "RUNNING", leaseExpiresAt: job.lease },
      data: {
        status: retry ? "PENDING" : "FAILED", lastErrorCode: code, leaseExpiresAt: null,
        completedAt: retry ? null : now, runAt: retry ? new Date(+now + retryDelay(job.attempts)) : undefined,
      },
    }));
  }
}
