import { AccessError, tenantAccess, type Actor, type TenantContext } from "@/lib/auth/access";
import type { MembershipRole, Prisma } from "@prisma/client";
import { codLabels, confirmationLabels, deliveryLabels, normalizedPhone, OrderInputError, parisDay } from "@/lib/orders/rules";
import { identityDb } from "@/repositories/identity";
import { readyOrderIds } from "./shipping-eligibility";

function visibleOrders({ company, membership }: TenantContext): Prisma.OrderWhereInput {
  return {
    companyId: company.id,
    ...(membership.role === "AGENT" ? { assignedToMembershipId: membership.id } : {}),
  };
}

const orderFields = {
  id: true, reference: true, externalReference: true, confirmationStatus: true, deliveryStatus: true,
  codStatus: true, shippingCity: true, codAmount: true, createdAt: true, assignedToMembershipId: true,
  store: { select: { id: true, name: true } }, customer: { select: { name: true, phone: true } },
} as const;

type Filters = Record<string, string | undefined>;

function status<T extends string>(value: string | undefined, labels: Record<T, string>): T | undefined {
  if (!value) return undefined;
  if (!Object.hasOwn(labels, value)) throw new AccessError(400, "Filtre de statut invalide.");
  return value as T;
}

function orderFilter(filters: Filters, context: TenantContext): Prisma.OrderWhereInput {
  const query = filters.q?.trim().slice(0, 120);
  const phone = query && normalizedPhone(query);
  try {
    const from = filters.from ? parisDay(filters.from) : undefined;
    const to = filters.to ? parisDay(filters.to, true) : undefined;
    if (from && to && from >= to) throw new OrderInputError("La date de début doit précéder la date de fin.");
    return {
      ...visibleOrders(context),
      storeId: filters.store || undefined,
      confirmationStatus: status(filters.confirmation, confirmationLabels),
      deliveryStatus: status(filters.delivery, deliveryLabels),
      ...(filters.shipped === "1" ? { AND: [{ deliveryStatus: { not: "NOT_SHIPPED" } }] } : {}),
      codStatus: context.membership.role === "MERCHANT" ? status(filters.cod, codLabels) : undefined,
      createdAt: from || to ? { gte: from, lt: to } : undefined,
      ...(context.membership.role === "MERCHANT" && filters.agent ? {
        assignedToMembershipId: filters.agent === "unassigned" ? null : filters.agent,
      } : {}),
      ...(query ? { OR: [
        { reference: { contains: query, mode: "insensitive" } },
        { externalReference: { contains: query, mode: "insensitive" } },
        { customer: { name: { contains: query, mode: "insensitive" } } },
        ...(/^[+\d]+$/.test(phone || "") ? [{ customer: { phone: { contains: phone } } }] : []),
      ] } : {}),
    };
  } catch (error) {
    if (error instanceof OrderInputError) throw new AccessError(400, error.message);
    throw error;
  }
}

export function orderAgents(actor: Actor, companyId: string) {
  return identityDb().$queryRaw<{ id: string; name: string | null; email: string | null }[]>`
    SELECT id, name, email FROM public.sellflow_list_team(${actor.id}, ${companyId}) WHERE role = 'AGENT' AND active`;
}

export function orderList(actor: Actor, companyId: string, roles: readonly MembershipRole[] = ["MERCHANT", "AGENT"], filters: Filters = {}) {
  return tenantAccess(actor, companyId, roles, async (tx, context) => {
    const where = orderFilter(filters, context);
    if (filters.ready === "1") {
      where.id = { in: (await readyOrderIds(tx, companyId)).map(({ id }) => id) };
      const ready: Prisma.OrderWhereInput = { confirmationStatus: "CONFIRMED", deliveryStatus: "NOT_SHIPPED", shipment: null };
      where.AND = [where.AND ?? [], ready].flat();
    }
    const perPage = 20;
    const total = await tx.order.count({ where });
    const pages = Math.max(1, Math.ceil(total / perPage));
    const page = Math.min(pages, /^\d{1,8}$/.test(filters.page ?? "") ? Math.max(1, Number(filters.page)) : 1);
    const direction = filters.sort === "oldest" || filters.sort === "amountAsc" ? "asc" : "desc";
    const field = filters.sort === "amountAsc" || filters.sort === "amountDesc" ? "codAmount" : "createdAt";
    const orders = await tx.order.findMany({
      where, select: { ...orderFields, codStatus: context.membership.role === "MERCHANT" },
      orderBy: [{ [field]: direction }, { id: direction }], take: perPage, skip: (page - 1) * perPage,
    });
    return { ...context, orders, page, pages, total };
  });
}

export function orderOptions(actor: Actor, companyId: string, roles: readonly MembershipRole[] = ["MERCHANT", "AGENT"]) {
  return tenantAccess(actor, companyId, roles, async (tx, context) => ({
    ...context,
    stores: await tx.store.findMany({ where: { companyId }, select: { id: true, name: true, active: true }, orderBy: { name: "asc" } }),
    agents: context.membership.role === "MERCHANT" ? await orderAgents(actor, companyId) : [],
  }));
}

export function orderCreationStores(actor: Actor, companyId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const stores = await tx.store.findMany({
      where: { companyId, active: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        products: {
          where: { companyId, active: true },
          orderBy: [{ name: "asc" }, { id: "asc" }],
          select: { id: true, name: true, price: true },
        },
      },
    });
    return stores.map(({ products, ...store }) => ({
      ...store,
      products: products.map((product) => ({ ...product, price: product.price.toFixed(2) })),
    }));
  });
}

export function orderDetails(actor: Actor, companyId: string, orderId: string, roles: readonly MembershipRole[] = ["MERCHANT", "AGENT"]) {
  return tenantAccess(actor, companyId, roles, async (tx, context) => {
    const order = await tx.order.findFirst({
      where: { ...visibleOrders(context), id: orderId },
      select: {
        ...orderFields, codStatus: context.membership.role === "MERCHANT", shippingAddress: true, internalNote: true, source: true,
        customer: { select: { name: true, phone: true, email: true } },
        items: { select: { id: true, label: true, quantity: true, unitPrice: true }, orderBy: { id: "asc" } },
        history: {
          where: context.membership.role === "AGENT" ? { event: { notIn: ["COLLECTION_RECORDED", "PAYOUT_RECORDED"] } } : undefined,
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        },
        shipment: { select: { id: true } },
      },
    });
    if (!order) throw new AccessError(404, "Commande inaccessible.");
    return { ...context, order };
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
