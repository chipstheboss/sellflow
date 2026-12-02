import { AccessError, tenantAccess, type Actor, type TenantContext } from "@/lib/auth/access";
import type { MembershipRole, Prisma } from "@prisma/client";

function visibleOrders({ company, membership }: TenantContext): Prisma.OrderWhereInput {
  return {
    companyId: company.id,
    ...(membership.role === "AGENT" ? { assignedToMembershipId: membership.id } : {}),
  };
}

const orderFields = { id: true, reference: true, confirmationStatus: true, deliveryStatus: true, shippingCity: true } as const;

export function orderList(actor: Actor, companyId: string, roles: readonly MembershipRole[] = ["MERCHANT", "AGENT"]) {
  return tenantAccess(actor, companyId, roles, async (tx, context) => ({
    ...context,
    orders: await tx.order.findMany({
      where: visibleOrders(context),
      select: orderFields,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 50,
    }),
  }));
}

export function orderDetails(actor: Actor, companyId: string, orderId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT", "AGENT"], async (tx, context) => {
    const order = await tx.order.findFirst({
      where: { ...visibleOrders(context), id: orderId },
      select: {
        ...orderFields, shippingAddress: true,
        customer: { select: { name: true, phone: true } },
      },
    });
    if (!order) throw new AccessError(404, "Commande inaccessible.");
    return { order };
  });
}

export function customerList(actor: Actor, companyId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => ({
    customers: await tx.customer.findMany({
      where: { companyId }, select: { id: true, name: true, phone: true },
      orderBy: [{ name: "asc" }, { id: "asc" }], take: 50,
    }),
  }));
}
