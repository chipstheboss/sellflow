import { randomUUID } from "node:crypto";
import { AccessError, tenantAccess, type Actor } from "../lib/auth/access";
import { available, carrierBinding, carrierConfig, carrierCreateKey, integrationMode } from "../lib/integrations/config";
import { carrierStatus } from "../lib/integrations/carrier";
import { eventKey, object } from "../lib/integrations/http";
import { carrierRequest, enqueueIntegration } from "./integration-jobs";
import { activeStore, lockOrder } from "./orders";
import { validShippingDetails } from "./shipping-eligibility";

export function integrationOverview(actor: Actor, companyId: string, storeId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const store = await tx.store.findFirst({ where: { id: storeId, companyId }, select: { active: true } });
    if (!store) throw new AccessError(404, "Boutique introuvable.");
    const scope = { companyId, storeId };
    const mode = integrationMode();
    const shopify = available("shopify", scope);
    const whatsapp = available("whatsapp", scope);
    const carrier = available("carrier", scope);
    const shopifyJobs = shopify ? await tx.backgroundJob.findMany({
      where: { ...scope, type: "INTEGRATION", payload: { path: ["action"], equals: "SHOPIFY_ORDER" } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 10,
      select: { id: true, status: true, lastErrorCode: true, createdAt: true },
    }) : [];
    return { mode, shopify, whatsapp, carrier, active: store.active, shopifyJobs };
  });
}

export function simulateShopify(actor: Actor, companyId: string, storeId: string, body: Record<string, unknown>) {
  if (integrationMode() !== "simulated") throw new AccessError(404, "Simulation indisponible.");
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    await activeStore(tx, companyId, storeId);
    const id = typeof body.externalId === "string" && /^\d{1,24}$/.test(body.externalId) ? body.externalId : null;
    if (!id) throw new AccessError(400, "Saisissez un identifiant Shopify numérique.");
    const idGid = "gid://shopify/Order/" + id;
    const inserted = await enqueueIntegration(tx, { companyId, storeId }, [{
      key: eventKey("shopify-demo", storeId, idGid), mode: "simulated", action: "SHOPIFY_ORDER", data: { id: idGid },
    }]);
    return { queued: inserted > 0 };
  });
}

export function requestCarrierCreation(actor: Actor, companyId: string, orderId: string, body: Record<string, unknown>) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const order = await lockOrder(tx, companyId, orderId);
    const scope = { companyId, storeId: order.storeId };
    const mode = integrationMode();
    if (mode === "off" || !available("carrier", scope)) throw new AccessError(404, "Transporteur intégré indisponible.");
    if (order.confirmationStatus !== "CONFIRMED" || order.shipment || order.deliveryStatus !== "NOT_SHIPPED"
      || !await validShippingDetails(tx, companyId, orderId)) throw new AccessError(409, "Commande non expédiable.");
    await activeStore(tx, companyId, order.storeId);
    const carrierId = mode === "live" ? carrierConfig()?.carrierId : body.carrierId;
    if (typeof carrierId !== "string" || !await tx.carrier.findFirst({ where: { ...scope, id: carrierId, active: true }, select: { id: true } })) {
      throw new AccessError(400, "Sélectionnez un transporteur actif de cette boutique.");
    }

    const binding = mode === "live" ? carrierBinding() : null;
    const existing = await carrierRequest(tx, companyId, orderId);
    if (existing) {
      const previous = object(existing.payload);
      if (previous.mode !== mode || object(previous.data).carrierId !== carrierId || (mode === "live" && object(previous.data).binding !== binding)) {
        throw new AccessError(409, "La demande précédente doit être rapprochée avec le transporteur d’origine.");
      }
      if (existing.status === "FAILED" || existing.status === "CANCELLED") {
        await tx.backgroundJob.update({ where: { id: existing.id }, data: {
          status: "PENDING", attempts: 0, runAt: new Date(), completedAt: null, lastErrorCode: null,
        } });
      }
      return { queued: true };
    }
    const clientReference = "SF-CARRIER-" + randomUUID().replaceAll("-", "");
    await enqueueIntegration(tx, scope, [{
      key: carrierCreateKey(orderId), mode, action: "CARRIER_CREATE", orderId, data: { carrierId, clientReference, binding },
    }]);
    return { queued: true };
  });
}

export function requestCarrierStatus(actor: Actor, companyId: string, orderId: string, body: Record<string, unknown>) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const order = await lockOrder(tx, companyId, orderId);
    const scope = { companyId, storeId: order.storeId };
    const mode = integrationMode();
    if (mode === "off" || !available("carrier", scope)) throw new AccessError(404, "Transporteur intégré indisponible.");
    const shipment = await tx.shipment.findUnique({
      where: { companyId_orderId: { companyId, orderId } }, select: { integrationKey: true, carrierId: true },
    });
    if (!shipment?.integrationKey) throw new AccessError(409, "Ce colis ne possède aucun suivi intégré.");
    const initial = await carrierRequest(tx, companyId, orderId);
    if (object(initial?.payload).mode !== mode || (mode === "live" && (shipment.carrierId !== carrierConfig()?.carrierId
      || object(object(initial?.payload).data).binding !== carrierBinding()))) {
      throw new AccessError(409, "Le mode de suivi de ce colis a changé.");
    }
    const clientReference = shipment.integrationKey;
    if (mode === "live") {
      const syncKey = eventKey("carrier-sync", clientReference, String(Math.floor(Date.now() / 15000)));
      await enqueueIntegration(tx, scope, [{ key: syncKey, mode, orderId, action: "CARRIER_SYNC", data: { clientReference, binding: carrierBinding() } }]);
    } else {
      if (!carrierStatus(body.status)) throw new AccessError(400, "Statut simulé invalide.");
      const observedAt = new Date().toISOString();
      await enqueueIntegration(tx, scope, [{
        key: eventKey("carrier-demo", clientReference, observedAt, body.status), mode, orderId,
        action: "CARRIER_STATUS", data: { clientReference, observedAt, status: body.status },
      }]);
    }
    return { queued: true };
  });
}
