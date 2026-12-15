import { Prisma } from "@prisma/client";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { deliveryLabels, OrderInputError, parisDay, type Delivery } from "@/lib/orders/rules";
import { carrierCsv, trackingUrl } from "@/lib/orders/shipping";
import { activeDriverOptions } from "./driver-deliveries";
import { lockOrder, transitionDelivery } from "./orders";
import { readyOrderIds, validShippingDetails } from "./shipping-eligibility";
import { available, carrierBinding, carrierConfig, integrationMode } from "../lib/integrations/config";
import { carrierBlocksManual, carrierRequest } from "./integration-jobs";
import { object } from "../lib/integrations/http";

const parisDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", dateStyle: "short" });

export function shipmentPanel(actor: Actor, companyId: string, orderId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const order = await tx.order.findFirst({
      where: { companyId, id: orderId },
      select: { storeId: true, confirmationStatus: true, deliveryStatus: true, collectedAmount: true,
        shipment: { include: { carrier: true } } },
    });
    if (!order) throw new AccessError(404, "Commande inaccessible.");
    const ready = order.confirmationStatus === "CONFIRMED" && order.deliveryStatus === "NOT_SHIPPED"
      && !order.shipment && await validShippingDetails(tx, companyId, orderId);
    const carriers = ready ? await tx.carrier.findMany({
      where: { companyId, storeId: order.storeId, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" },
    }) : [];
    const shipment = order.shipment;
    const mode = available("carrier", { companyId, storeId: order.storeId }) ? integrationMode() : "off";
    const integrated = mode !== "off" || shipment?.integrationKey || ready ? await carrierRequest(tx, companyId, orderId) : null;
    const manualLocked = Boolean(integrated && !(integrated.status === "FAILED" && integrated.lastErrorCode === "PROVIDER_REJECTED"));
    const trackingJob = shipment?.integrationKey && mode !== "off" ? await tx.backgroundJob.findFirst({
      where: { companyId, orderId, type: "INTEGRATION", OR: [
        { payload: { path: ["action"], equals: "CARRIER_SYNC" } }, { payload: { path: ["action"], equals: "CARRIER_STATUS" } },
      ] }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { status: true, lastErrorCode: true },
    }) : null;
    const configuredCarrierId = mode === "live" ? carrierConfig()?.carrierId : undefined;
    const drivers = shipment && !shipment.integrationKey ? await activeDriverOptions(actor, companyId) : null;
    return {
      drivers, driverMembershipId: shipment?.driverMembershipId ?? null,
      ready, carriers, manualLocked, integration: mode === "off" ? null : {
        mode, status: integrated?.status ?? null, error: integrated?.lastErrorCode ?? null,
        trackingJob,
        carrierId: configuredCarrierId,
        canTrack: Boolean(shipment?.integrationKey && object(integrated?.payload).mode === mode && (!configuredCarrierId || (shipment.carrierId === configuredCarrierId
          && object(object(integrated?.payload).data).binding === carrierBinding()))),
      }, today: parisDate.format(new Date()), status: order.deliveryStatus, collected: order.collectedAmount !== null,
      shipment: shipment && {
        carrier: shipment.carrier.name, number: shipment.trackingNumber, date: parisDate.format(shipment.shippedAt),
        link: trackingUrl(shipment.carrier.trackingUrlTemplate, shipment.trackingNumber, shipment.carrier.websiteUrl),
      },
    };
  });
}

export async function recordShipment(actor: Actor, companyId: string, orderId: string, body: Record<string, unknown>) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx, { membership }) => {
    const { carrierId, shippedOn } = body;
    const trackingNumber = typeof body.trackingNumber === "string" ? body.trackingNumber.trim() : "";
    if (typeof carrierId !== "string" || !carrierId || !trackingNumber || trackingNumber.length > 100 || /[\u0000-\u001f\u007f]/.test(trackingNumber)) {
      throw new AccessError(400, "Sélectionnez un transporteur et saisissez un numéro de suivi valide.");
    }
    let shippedAt: Date;
    try {
      if (typeof shippedOn !== "string" || shippedOn > parisDate.format(new Date())) throw new OrderInputError("Date d’expédition invalide.");
      shippedAt = parisDay(shippedOn);
    } catch (error) {
      if (error instanceof OrderInputError) throw new AccessError(400, error.message);
      throw error;
    }
    const order = await lockOrder(tx, companyId, orderId);
    if (await carrierBlocksManual(tx, companyId, orderId)) throw new AccessError(409, "Une demande transporteur intégrée doit être rapprochée avant la saisie manuelle.");
    if (order.confirmationStatus !== "CONFIRMED" || order.deliveryStatus !== "NOT_SHIPPED" || order.shipment
      || !await validShippingDetails(tx, companyId, orderId)) {
      throw new AccessError(409, "Cette commande ne peut pas être expédiée.");
    }
    const [carrier] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM public."Carrier"
      WHERE id = ${carrierId} AND "companyId" = ${companyId} AND "storeId" = ${order.storeId} AND active
      FOR SHARE`;
    if (!carrier) throw new AccessError(400, "Sélectionnez un transporteur actif de cette boutique.");
    try {
      await tx.shipment.create({ data: { companyId, storeId: order.storeId, orderId, carrierId, trackingNumber, shippedAt } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AccessError(409, "Ce numéro de suivi ou cette expédition est déjà enregistré.");
      }
      throw error;
    }
    return transitionDelivery(tx, companyId, orderId, "SHIPPED", {
      actorMembershipId: membership.id, origin: "MERCHANT", note: "Expédition enregistrée.",
    });
  });
}

function deliveryStatus(value: unknown): Delivery {
  if (typeof value !== "string" || !Object.hasOwn(deliveryLabels, value)) throw new AccessError(400, "Statut de livraison invalide.");
  return value as Delivery;
}

export function updateShipmentStatus(actor: Actor, companyId: string, orderId: string, body: Record<string, unknown>) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx, { membership }) => {
    const target = deliveryStatus(body.status);
    const expected = deliveryStatus(body.expectedStatus);
    if (body.correction !== undefined && typeof body.correction !== "boolean") throw new AccessError(400, "Type de transition invalide.");
    const correction = body.correction === true;
    if (target === "NOT_SHIPPED" || (!correction && target === "SHIPPED")) throw new AccessError(409, "Transition de livraison interdite.");
    const note = correction && typeof body.reason === "string" ? body.reason.trim() : null;
    if (note?.includes("\u0000")) throw new AccessError(400, "Motif de correction invalide.");
    const result = await transitionDelivery(tx, companyId, orderId, target, { actorMembershipId: membership.id, origin: "MERCHANT", note }, { expected, correction });
    if (result.changed) await tx.shipment.updateMany({ where: { companyId, orderId, integrationKey: { not: null } }, data: { providerObservedAt: new Date() } });
    return result;
  });
}

async function carrierRows(actor: Actor, companyId: string, ids: string[]) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const orders = await tx.order.findMany({ where: { companyId, id: { in: ids } }, include: { customer: true } });
    if (orders.length !== ids.length) throw new AccessError(404, "Commande inaccessible.");
    if ((await readyOrderIds(tx, companyId, ids)).length !== ids.length) {
      throw new AccessError(409, "La sélection contient une commande qui n’est plus prête à expédier.");
    }
    const byId = new Map(orders.map((order) => [order.id, order]));
    return ids.map((id) => {
      const order = byId.get(id)!;
      return [order.reference, order.customer.name, order.customer.phone, order.shippingAddress, order.shippingCity, order.codAmount.toFixed(2)];
    });
  });
}

export async function carrierCopy(actor: Actor, companyId: string, orderId: string) {
  const [[reference, name, phone, address, city, amount]] = await carrierRows(actor, companyId, [orderId]);
  return { text: [reference, name, phone, address, city, `${amount} MAD à encaisser`].join("\n") };
}

export async function exportShipments(actor: Actor, companyId: string, value: unknown) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 50
    || !value.every((id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(id))) {
    throw new AccessError(400, "Sélectionnez entre 1 et 50 commandes.");
  }
  const rows = await carrierRows(actor, companyId, [...new Set<string>(value)]);
  return new Response(carrierCsv(rows), { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sellflow-expeditions.csv"',
  } });
}
