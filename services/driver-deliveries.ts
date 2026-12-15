import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { driverDeliveryTargets, finalDelivery } from "@/lib/orders/shipping";
import { clearedDriverLocation } from "@/lib/orders/location";
import { identityDb } from "@/repositories/identity";
import { lockOrder, transitionDelivery } from "./orders";

export function activeDriverOptions(actor: Actor, companyId: string) {
  return identityDb().$queryRaw<{ id: string; name: string | null; email: string | null }[]>`
    SELECT id, name, email FROM public.sellflow_list_team(${actor.id}, ${companyId})
    WHERE role = 'DRIVER' AND active ORDER BY name, email, id`;
}

export async function lockActiveDriver(tx: Prisma.TransactionClient, companyId: string, driverId: string) {
  const [driver] = await tx.$queryRaw<{ updatedAt: Date }[]>`
    SELECT "updatedAt" FROM public."Membership" WHERE "companyId" = ${companyId} AND id = ${driverId}
      AND role = 'DRIVER' AND active FOR SHARE`;
  return driver;
}

export function assignDriver(actor: Actor, companyId: string, orderId: string, value: unknown) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx, { membership }) => {
    if (value !== null && (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(value))) {
      throw new AccessError(400, "Choisissez un livreur ou retirez l’affectation.");
    }
    const order = await lockOrder(tx, companyId, orderId);
    const shipment = order.shipment;
    if (!shipment || shipment.integrationKey || finalDelivery(order.deliveryStatus)) {
      throw new AccessError(409, "Seul un colis en cours d’expédition interne peut être affecté.");
    }
    if (value && !await lockActiveDriver(tx, companyId, value)) {
      throw new AccessError(400, "Choisissez un livreur actif de votre entreprise.");
    }
    if (shipment.driverMembershipId === value) return { changed: false };
    await tx.shipment.update({ where: { id: shipment.id }, data: { driverMembershipId: value, ...clearedDriverLocation } });
    await tx.orderHistory.create({ data: {
      companyId, orderId, actorMembershipId: membership.id, event: "DRIVER_ASSIGNED", origin: "MERCHANT",
      idempotencyKey: randomUUID(),
      note: value ? (shipment.driverMembershipId ? "Livreur réaffecté." : "Colis affecté à un livreur.") : "Affectation du livreur retirée.",
    } });
    return { changed: true };
  });
}

export function driverDeliveries(actor: Actor, companyId: string) {
  return tenantAccess(actor, companyId, ["DRIVER"], (tx, { membership }) => tx.shipment.findMany({
    where: { companyId, driverMembershipId: membership.id, integrationKey: null },
    orderBy: [{ shippedAt: "desc" }, { id: "desc" }],
    select: {
      id: true, orderId: true, trackingNumber: true,
      order: { select: {
        reference: true, deliveryStatus: true, shippingAddress: true, shippingCity: true, codAmount: true,
        customer: { select: { name: true, phone: true } },
      } },
    },
  }));
}

export function updateDriverDelivery(actor: Actor, companyId: string, orderId: string, body: Record<string, unknown>) {
  return tenantAccess(actor, companyId, ["DRIVER"], async (tx, { membership }) => {
    const order = await lockOrder(tx, companyId, orderId);
    if (order.shipment?.driverMembershipId !== membership.id || order.shipment.integrationKey
      || !await lockActiveDriver(tx, companyId, membership.id)) {
      throw new AccessError(404, "Commande inaccessible.");
    }
    if (body.expectedStatus !== order.deliveryStatus) {
      throw new AccessError(409, "Le statut a changé. Actualisez vos livraisons.");
    }
    const { status, reason } = body;
    if ((status !== "IN_TRANSIT" && status !== "DELIVERED" && status !== "FAILED")
      || !driverDeliveryTargets(order.deliveryStatus).includes(status)) {
      throw new AccessError(409, "Transition de livraison interdite.");
    }
    if (status === "FAILED" && (typeof reason !== "string" || !reason.trim() || reason.length > 500 || reason.includes("\u0000"))) {
      throw new AccessError(400, "Indiquez le motif de l’échec, entre 1 et 500 caractères.");
    }
    return transitionDelivery(tx, companyId, orderId, status, {
      actorMembershipId: membership.id, origin: "DRIVER",
      note: status === "FAILED" && typeof reason === "string" ? reason.trim() : null,
    }, { expected: order.deliveryStatus });
  });
}
