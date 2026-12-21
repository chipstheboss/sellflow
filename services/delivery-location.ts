import { randomUUID } from "node:crypto";
import type { DeliveryStatus, Prisma } from "@prisma/client";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { clearedDriverLocation, lastKnownLifetime, liveLocationLifetime, type LiveLocation } from "@/lib/orders/location";
import { lockActiveDriver } from "./driver-deliveries";
import { lockOrder } from "./orders";

export const liveLocationFields = {
  driverLocationAt: true, driverLatitude: true, driverLongitude: true, driverLocationMembershipVersion: true,
  driver: { select: { active: true, role: true, updatedAt: true } },
} satisfies Prisma.ShipmentSelect;

type LocationFields = Prisma.ShipmentGetPayload<{ select: typeof liveLocationFields }>;

export function visibleDeliveryLocation(status: DeliveryStatus, shipment: LocationFields | null, approximate = false): LiveLocation | null {
  if (status !== "IN_TRANSIT" || !shipment) return null;
  const { driver, driverLatitude: latitude, driverLongitude: longitude, driverLocationAt: observedAt, driverLocationMembershipVersion } = shipment;
  if (!driver?.active || driver.role !== "DRIVER" || driver.updatedAt.getTime() !== driverLocationMembershipVersion?.getTime()
    || latitude === null || longitude === null || !observedAt || Date.now() - observedAt.getTime() >= lastKnownLifetime) return null;
  return {
    latitude: approximate ? Number(latitude.toFixed(3)) : latitude,
    longitude: approximate ? Number(longitude.toFixed(3)) : longitude,
    stale: Date.now() - observedAt.getTime() >= liveLocationLifetime,
    observedAt: observedAt.toISOString(),
  };
}

export function merchantDeliveryLocation(actor: Actor, companyId: string, orderId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const order = await tx.order.findFirst({
      where: { companyId, id: orderId },
      select: { deliveryStatus: true, shipment: { select: liveLocationFields } },
    });
    if (!order) throw new AccessError(404, "Commande inaccessible.");
    return { status: order.deliveryStatus, location: visibleDeliveryLocation(order.deliveryStatus, order.shipment) };
  });
}

export function publishDriverLocation(actor: Actor, companyId: string, orderId: string,
  action: "start" | "update" | "stop", body: Record<string, unknown>) {
  return tenantAccess(actor, companyId, ["DRIVER"], async (tx, { membership }) => {
    const order = await lockOrder(tx, companyId, orderId);
    const assigned = order.shipment;
    if (!assigned || assigned.driverMembershipId !== membership.id || assigned.integrationKey) {
      throw new AccessError(404, "Colis inaccessible.");
    }
    const driver = await lockActiveDriver(tx, companyId, membership.id);
    if (!driver) throw new AccessError(404, "Colis inaccessible.");

    const { sessionId, latitude, longitude } = body;
    const shipment = await tx.shipment.findUniqueOrThrow({
      where: { id: assigned.id },
      select: { driverLocationSession: true, driverLocationMembershipVersion: true, driverLocationAt: true },
    });
    const currentSession = typeof sessionId === "string" && sessionId === shipment.driverLocationSession;
    if (action === "stop") {
      if (currentSession) await tx.shipment.update({ where: { id: assigned.id }, data: clearedDriverLocation });
      return { sharing: false };
    }

    if (order.deliveryStatus !== "IN_TRANSIT") throw new AccessError(409, "Le colis doit être en transit.");
    if (typeof latitude !== "number" || !Number.isFinite(latitude) || Math.abs(latitude) > 90
      || typeof longitude !== "number" || !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
      throw new AccessError(400, "Position GPS invalide.");
    }

    const now = new Date();
    if (action === "update") {
      const elapsed = now.getTime() - (shipment.driverLocationAt?.getTime() ?? 0);
      if (!currentSession || shipment.driverLocationMembershipVersion?.getTime() !== driver.updatedAt.getTime()
        || elapsed >= lastKnownLifetime) throw new AccessError(409, "Partage terminé. Relancez-le depuis ce colis.");
      if (elapsed < 2_000) return { sessionId };
    }

    const session = action === "start" ? randomUUID() : shipment.driverLocationSession;
    await tx.shipment.update({ where: { id: assigned.id }, data: {
      driverLocationSession: session, driverLocationMembershipVersion: driver.updatedAt,
      driverLatitude: latitude, driverLongitude: longitude, driverLocationAt: now,
    } });
    return { sessionId: session };
  });
}
