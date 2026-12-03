import { Prisma, type CodStatus } from "@prisma/client";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { financialAmount, financialDate, financialLabels, financialMeasures, operationDate, payoutReference } from "@/lib/finance";
import { OrderInputError, parisDay } from "@/lib/orders/rules";
import { spreadsheetCsv } from "@/lib/orders/shipping";
import { lockOrder } from "./orders";

const roles = ["MERCHANT"] as const;
const zero = new Prisma.Decimal(0);
type Filters = Record<string, string | undefined>;
const financeFields = {
  id: true, reference: true, createdAt: true, codAmount: true, collectedAmount: true, collectedAt: true,
  paidOutAmount: true, codStatus: true, deliveryStatus: true, store: { select: { id: true, name: true } },
} satisfies Prisma.OrderSelect;
const byMeasure = {
  revenue: { deliveryStatus: "DELIVERED" },
  collected: { collectedAmount: { not: null } },
  paidOut: { paidOutAmount: { gt: zero } },
  remaining: { codStatus: { in: ["COLLECTED", "PARTIALLY_PAID_OUT"] } },
} satisfies Record<keyof typeof financialMeasures, Prisma.OrderWhereInput>;

function validated<T>(parse: () => T) {
  try { return parse(); }
  catch (error) {
    if (error instanceof OrderInputError) throw new AccessError(400, error.message);
    throw error;
  }
}

function financeFilter(companyId: string, filters: Filters): Prisma.OrderWhereInput {
  return validated(() => {
    const status = filters.status;
    if (status && !Object.hasOwn(financialLabels, status)) throw new OrderInputError("Statut financier invalide.");
    const measure = filters.measure;
    if (measure && !Object.hasOwn(byMeasure, measure)) throw new OrderInputError("Indicateur financier invalide.");
    const from = filters.from ? parisDay(filters.from) : undefined;
    const until = filters.to ? parisDay(filters.to, true) : undefined;
    if (from && until && from >= until) throw new OrderInputError("La date de début doit précéder la date de fin.");
    return {
      companyId, storeId: filters.store || undefined, codStatus: status ? status as CodStatus : undefined,
      AND: measure ? [byMeasure[measure as keyof typeof byMeasure]] : undefined,
      createdAt: from || until ? { gte: from, lt: until } : undefined,
      reference: filters.q?.trim() ? { contains: filters.q.trim().slice(0, 120), mode: "insensitive" } : undefined,
    };
  });
}

function amounts(order: { codAmount: Prisma.Decimal; collectedAmount: Prisma.Decimal | null; paidOutAmount: Prisma.Decimal }) {
  return {
    expected: order.codAmount.toFixed(2), collected: order.collectedAmount?.toFixed(2) ?? null,
    paidOut: order.paidOutAmount.toFixed(2), remaining: (order.collectedAmount ?? zero).minus(order.paidOutAmount).toFixed(2),
  };
}

export function financeList(actor: Actor, companyId: string, filters: Filters) {
  return tenantAccess(actor, companyId, roles, async (tx) => {
    const where = financeFilter(companyId, filters);
    const totals = await tx.order.aggregate({ where, _count: true, _sum: { codAmount: true, collectedAmount: true, paidOutAmount: true } });
    const pages = Math.max(1, Math.ceil(totals._count / 20));
    const page = Math.min(pages, /^\d{1,8}$/.test(filters.page ?? "") ? Math.max(1, Number(filters.page)) : 1);
    const orders = await tx.order.findMany({
      where, select: financeFields, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 20, skip: (page - 1) * 20,
    });
    const stores = await tx.store.findMany({ where: { companyId }, select: { id: true, name: true }, orderBy: { name: "asc" } });
    return {
      page, pages, total: totals._count, stores,
      totals: amounts({ codAmount: totals._sum.codAmount ?? zero, collectedAmount: totals._sum.collectedAmount ?? zero,
        paidOutAmount: totals._sum.paidOutAmount ?? zero }),
      orders: orders.map((order) => ({
        id: order.id, reference: order.reference, store: order.store.name, status: order.codStatus,
        createdOn: financialDate(order.createdAt), ...amounts(order),
      })),
    };
  });
}

export function financeOrder(actor: Actor, companyId: string, orderId: string) {
  return tenantAccess(actor, companyId, roles, async (tx) => {
    const order = await tx.order.findFirst({
      where: { companyId, id: orderId },
      select: { ...financeFields, payouts: {
        where: { companyId }, orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        select: { id: true, reference: true, amount: true, paidAt: true },
      } },
    });
    if (!order) throw new AccessError(404, "Commande inaccessible.");
    return {
      reference: order.reference, store: order.store.name, status: order.codStatus,
      delivered: order.deliveryStatus === "DELIVERED",
      collectedOn: order.collectedAt ? financialDate(order.collectedAt) : null, ...amounts(order),
      payouts: order.payouts.map((payout) => ({
        id: payout.id, reference: payout.reference, amount: payout.amount.toFixed(2), paidOn: financialDate(payout.paidAt),
      })),
    };
  });
}

export function recordCollection(actor: Actor, companyId: string, orderId: string, body: Record<string, unknown>) {
  return tenantAccess(actor, companyId, roles, async (tx, { membership }) => {
    const amount = new Prisma.Decimal(validated(() => financialAmount(body.amount)));
    const collectedAt = validated(() => operationDate(body.collectedOn));
    const order = await lockOrder(tx, companyId, orderId);
    if (order.deliveryStatus !== "DELIVERED") throw new AccessError(409, "La commande doit être livrée avant la saisie de l’encaissement.");
    if (order.collectedAmount !== null) throw new AccessError(409, "L’encaissement de cette commande est déjà enregistré.");
    const updated = await tx.order.update({
      where: { id: order.id }, data: { collectedAt, collectedAmount: amount }, select: financeFields,
    });
    await tx.orderHistory.create({ data: {
      companyId, orderId, actorMembershipId: membership.id, origin: "MERCHANT", event: "COLLECTION_RECORDED",
      idempotencyKey: "cod-collection", previousCod: order.codStatus, nextCod: updated.codStatus,
      note: `Encaissement transporteur de ${amount.toFixed(2)} MAD enregistré.`,
    } });
    return { status: updated.codStatus, ...amounts(updated) };
  });
}

export async function recordPayout(actor: Actor, companyId: string, orderId: string, body: Record<string, unknown>) {
  try {
    return await tenantAccess(actor, companyId, roles, async (tx, { membership }) => {
      const amount = new Prisma.Decimal(validated(() => financialAmount(body.amount)));
      const reference = validated(() => payoutReference(body.reference));
      const paidAt = validated(() => operationDate(body.paidOn));
      const order = await lockOrder(tx, companyId, orderId);
      if (!order.collectedAmount || !order.collectedAt) throw new AccessError(409, "Enregistrez d’abord l’encaissement du transporteur.");
      if (financialDate(paidAt) < financialDate(order.collectedAt)) throw new AccessError(400, "La date du reversement précède l’encaissement.");
      if (amount.gt(order.collectedAmount.minus(order.paidOutAmount))) throw new AccessError(409, "Ce reversement dépasse le solde disponible.");
      const payout = await tx.payout.create({ data: { companyId, orderId, recordedByMembershipId: membership.id, reference, amount, paidAt } });
      // The database trigger posts the payout to the locked order and derives the COD status.
      const updated = await tx.order.findUniqueOrThrow({ where: { id: order.id }, select: financeFields });
      await tx.orderHistory.create({ data: {
        companyId, orderId, actorMembershipId: membership.id, origin: "MERCHANT", event: "PAYOUT_RECORDED",
        idempotencyKey: `payout:${payout.id}`, previousCod: order.codStatus, nextCod: updated.codStatus,
        note: `Reversement ${reference} de ${amount.toFixed(2)} MAD enregistré.`,
      } });
      return { id: payout.id, status: updated.codStatus, ...amounts(updated) };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AccessError(409, "Cette référence de reversement est déjà utilisée dans l’entreprise.");
    }
    throw error;
  }
}

export function financeExport(actor: Actor, companyId: string, filters: Filters) {
  return tenantAccess(actor, companyId, roles, async (tx) => {
    const orders = await tx.order.findMany({
      where: financeFilter(companyId, filters), select: financeFields, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 10001,
    });
    if (orders.length > 10000) throw new AccessError(400, "Resserrez les filtres pour exporter au maximum 10 000 commandes.");
    const csv = spreadsheetCsv(["Commande", "Boutique", "Créée le", "Statut", "COD attendu (MAD)", "Encaissé (MAD)",
      "Reversé (MAD)", "Solde à recevoir (MAD)"], orders.map((order) => {
      const { expected, collected, paidOut, remaining } = amounts(order);
      return [order.reference, order.store.name, financialDate(order.createdAt), financialLabels[order.codStatus],
        expected, collected ?? "", paidOut, remaining];
    }));
    return new Response(csv, { headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="sellflow-finances.csv"',
    } });
  });
}
