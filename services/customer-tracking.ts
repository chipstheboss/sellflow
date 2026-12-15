import type { ConfirmationStatus, DeliveryStatus } from "@prisma/client";
import { AccessError, type Actor } from "@/lib/auth/access";
import { withCompany } from "@/repositories/database";
import { identityDb } from "@/repositories/identity";
import { liveLocationFields, visibleDeliveryLocation } from "./delivery-location";

function verifiedCustomer(actor: Actor) {
  if (actor.isPlatformAdmin || !actor.email || !actor.emailVerified) {
    throw new AccessError(403, "Connectez-vous avec le compte utilisé pour passer commande.");
  }
}

export function customerOrders(actor: Actor) {
  verifiedCustomer(actor);
  return identityDb().$queryRaw<{
    reference: string; store: string; confirmationStatus: ConfirmationStatus; deliveryStatus: DeliveryStatus; createdAt: Date;
  }[]>`SELECT * FROM public.sellflow_customer_orders(${actor.id})`;
}

export async function customerTracking(actor: Actor, reference: string) {
  verifiedCustomer(actor);
  if (!/^SF-[A-F0-9]{32}$/.test(reference)) throw new AccessError(404, "Commande inaccessible.");
  const [scope] = await identityDb().$queryRaw<{ id: string; companyId: string }[]>`
    SELECT * FROM public.sellflow_customer_order_scope(${actor.id}, ${reference})`;
  if (!scope) throw new AccessError(404, "Commande inaccessible.");
  return withCompany(scope.companyId, async (tx) => {
    const order = await tx.order.findFirst({
      where: { ...scope, clientUserId: actor.id },
      select: {
        reference: true, createdAt: true, confirmationStatus: true, deliveryStatus: true,
        store: { select: { name: true } },
        shipment: { select: { trackingNumber: true, ...liveLocationFields } },
        history: {
          where: { event: { in: ["DELIVERY_CHANGED", "DELIVERY_CORRECTED"] }, nextDelivery: { not: null } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { id: true, createdAt: true, nextDelivery: true },
        },
      },
    });
    if (!order) throw new AccessError(404, "Commande inaccessible.");
    return {
      reference: order.reference, store: order.store.name, createdAt: order.createdAt.toISOString(),
      confirmationStatus: order.confirmationStatus, status: order.deliveryStatus,
      trackingNumber: order.shipment?.trackingNumber ?? null,
      events: order.history.map(({ id, createdAt, nextDelivery }) => ({ id, at: createdAt.toISOString(), status: nextDelivery })),
      location: visibleDeliveryLocation(order.deliveryStatus, order.shipment, true),
    };
  });
}
