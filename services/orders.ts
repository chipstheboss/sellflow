import { randomUUID } from "node:crypto";
import { Prisma, type ConfirmationStatus, type DeliveryStatus, type HistoryOrigin, type OrderSource } from "@prisma/client";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { canConfirm, OrderInputError, orderInput } from "@/lib/orders/rules";
import { deliveryTargets } from "@/lib/orders/shipping";
import { clearedDriverLocation } from "@/lib/orders/location";
import { notifyMerchants } from "./notification-events";
import { cancelUnanswered, enqueueRules } from "./automation-intents";
import { carrierBlocksManual } from "./integration-jobs";

export type OrderInput = ReturnType<typeof orderInput>;

export function parseOrder(body: Record<string, unknown>) {
  try { return orderInput(body); } catch (error) {
    if (error instanceof OrderInputError) throw new AccessError(400, error.message);
    throw error;
  }
}

export function isUniqueError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function lockReference(tx: Prisma.TransactionClient, companyId: string, storeId: string, reference: string | null) {
  if (!reference) return;
  const key = JSON.stringify([companyId, storeId, reference]);
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}

export async function activeStore(tx: Prisma.TransactionClient, companyId: string, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM public."Store" WHERE "companyId" = ${companyId} AND id = ${id} AND active FOR SHARE`;
  if (!rows.length) throw new AccessError(404, "Boutique active introuvable.");
}

const orderCreationNotes: Record<OrderSource, string> = {
  MANUAL: "Commande saisie manuellement.",
  CSV: "Commande importée par CSV.",
  SHOPIFY: "Commande importée depuis Shopify.",
  STOREFRONT: "Commande passée depuis la vitrine.",
};

export async function insertOrder(tx: Prisma.TransactionClient, context: { company: { id: string }; membership: { id: string } | null },
  storeId: string, data: OrderInput, source: OrderSource, checkout?: { clientUserId: string; checkoutId: string; checkoutFingerprint: string }) {
  const companyId = context.company.id;
  const { customer, items, ...fields } = data;
  const row = await tx.customer.create({ data: { companyId, ...customer }, select: { id: true } });
  const order = await tx.order.create({
    data: {
      companyId, storeId, customerId: row.id, reference: `SF-${randomUUID().replaceAll("-", "").toUpperCase()}`,
      source, ...fields, ...checkout, items: { create: items },
    },
    select: { id: true, reference: true },
  });
  await tx.orderHistory.create({
    data: {
      companyId, orderId: order.id, actorMembershipId: context.membership?.id, origin: context.membership ? "MERCHANT" : "SYSTEM", event: "CREATED",
      idempotencyKey: "created", nextConfirmation: "TO_PROCESS", nextDelivery: "NOT_SHIPPED", nextCod: "NOT_COLLECTED",
      note: orderCreationNotes[source],
    },
  });
  await enqueueRules(tx, { companyId, storeId, orderId: order.id }, "ORDER_CREATED");
  return order;
}

async function uniqueReference<T>(action: () => Promise<T>) {
  try { return await action(); } catch (error) {
    if (isUniqueError(error)) throw new AccessError(409, "Cette référence externe existe dans cette boutique.");
    throw error;
  }
}

async function resolveCatalogueItems(tx: Prisma.TransactionClient, companyId: string, storeId: string,
  rows: unknown, items: OrderInput["items"]) {
  if (!Array.isArray(rows)) return items;
  const productIds = rows.map((row: { productId?: unknown }) => {
    if (row.productId === undefined) return null;
    if (typeof row.productId !== "string" || !row.productId || row.productId.length > 200 || row.productId.includes("\u0000")) {
      throw new AccessError(400, "Produit du catalogue invalide.");
    }
    return row.productId;
  });
  const ids = [...new Set(productIds.filter((id) => id !== null))];
  if (!ids.length) return items;

  const products = await tx.$queryRaw<{ id: string; name: string; price: Prisma.Decimal }[]>`
    SELECT id, name, price FROM public."StoreProduct" WHERE "companyId" = ${companyId} AND "storeId" = ${storeId}
      AND active AND id IN (${Prisma.join(ids)}) ORDER BY id FOR SHARE`;
  const catalogue = new Map(products.map((product) => [product.id, product]));
  return items.map((item, index) => {
    const id = productIds[index];
    if (id === null) return item;
    const product = catalogue.get(id);
    if (!product) throw new AccessError(409, "Un produit sélectionné est indisponible dans cette boutique. Actualisez le formulaire.");
    const unitPrice = product.price.toFixed(2);
    if (unitPrice !== item.unitPrice) {
      throw new AccessError(409, "Le prix d’un produit sélectionné a changé. Actualisez le formulaire.");
    }
    return { ...item, label: product.name, unitPrice };
  });
}

export function createOrder(actor: Actor, companyId: string, body: Record<string, unknown>) {
  return uniqueReference(() => tenantAccess(actor, companyId, ["MERCHANT"], async (tx, context) => {
    if (typeof body.storeId !== "string") throw new AccessError(400, "Choisissez une boutique.");
    const input = parseOrder(body);
    await activeStore(tx, companyId, body.storeId);
    await lockReference(tx, companyId, body.storeId, input.externalReference);
    const items = await resolveCatalogueItems(tx, companyId, body.storeId, body.items, input.items);
    return insertOrder(tx, context, body.storeId, { ...input, items }, "MANUAL");
  }));
}

export async function lockOrder(tx: Prisma.TransactionClient, companyId: string, orderId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM public."Order" WHERE "companyId" = ${companyId} AND id = ${orderId} FOR UPDATE`;
  if (!rows.length) throw new AccessError(404, "Commande inaccessible.");
  return tx.order.findUniqueOrThrow({
    where: { companyId_id: { companyId, id: orderId } },
    include: { shipment: { select: { id: true, integrationKey: true, driverMembershipId: true } } },
  });
}

export function updateOrder(actor: Actor, companyId: string, orderId: string, body: Record<string, unknown>) {
  return uniqueReference(() => tenantAccess(actor, companyId, ["MERCHANT"], async (tx, context) => {
    const order = await lockOrder(tx, companyId, orderId);
    const noteOnly = Object.keys(body).length === 1 && "internalNote" in body;
    if (noteOnly) {
      if (typeof body.internalNote !== "string" || body.internalNote.length > 2000) throw new AccessError(400, "Note invalide.");
      await tx.order.update({ where: { id: orderId }, data: { internalNote: body.internalNote.trim() || null } });
    } else {
      if (order.deliveryStatus !== "NOT_SHIPPED" || order.shipment || await carrierBlocksManual(tx, companyId, orderId)) {
        throw new AccessError(409, "Les coordonnées, les lignes et le montant sont verrouillés pendant la réservation du colis ou après expédition.");
      }
      const { customer, items, ...fields } = parseOrder(body);
      const confirmed = order.confirmationStatus === "CONFIRMED";
      if (confirmed) {
        const saved = await tx.orderItem.findMany({
          where: { companyId, orderId }, select: { label: true, quantity: true, unitPrice: true },
        });
        const lineKey = ({ label, quantity, unitPrice }: OrderInput["items"][number]) => JSON.stringify([label, quantity, unitPrice]);
        const original = saved.map((line) => lineKey({ ...line, unitPrice: line.unitPrice.toFixed(2) })).sort();
        const proposed = items.map(lineKey).sort();
        if (order.codAmount.toFixed(2) !== fields.codAmount || original.length !== proposed.length ||
            original.some((line, index) => line !== proposed[index])) {
          throw new AccessError(409, "Les articles et le montant COD ne peuvent plus changer après confirmation.");
        }
      }
      await lockReference(tx, companyId, order.storeId, fields.externalReference);
      // Use a new snapshot on edit so older orders sharing this customer retain their contact data.
      if (order.source === "STOREFRONT") {
        const originalContact = await tx.customer.findUniqueOrThrow({ where: { id: order.customerId }, select: { email: true } });
        customer.email = originalContact.email;
      }
      const contact = await tx.customer.create({ data: { companyId, ...customer }, select: { id: true } });
      if (!confirmed) await tx.orderItem.deleteMany({ where: { companyId, orderId } });
      await tx.order.update({
        where: { id: orderId },
        data: { ...fields, customerId: contact.id, ...(!confirmed && { items: { create: items } }) },
      });
    }
    await tx.orderHistory.create({
      data: {
        companyId, orderId, actorMembershipId: context.membership.id, event: "UPDATED", origin: "MERCHANT",
        idempotencyKey: randomUUID(), note: noteOnly ? "Note interne mise à jour." : "Coordonnées ou contenu de la commande mis à jour.",
      },
    });
    return { id: orderId };
  }));
}

export function assignOrders(actor: Actor, companyId: string, orderIds: unknown, membershipId: unknown) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx, context) => {
    if (!Array.isArray(orderIds) || !orderIds.length || orderIds.length > 50 ||
        orderIds.some((id) => typeof id !== "string" || !id)) {
      throw new AccessError(400, "Sélectionnez entre une et 50 commandes.");
    }
    if (membershipId !== null && (typeof membershipId !== "string" || !membershipId)) throw new AccessError(400, "Agent invalide.");
    if (membershipId) {
      const agents = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM public."Membership" WHERE "companyId" = ${companyId} AND id = ${membershipId}
          AND role = 'AGENT' AND active FOR SHARE`;
      if (!agents.length) throw new AccessError(404, "Agent actif introuvable.");
    }
    let updated = 0;
    for (const id of [...new Set<string>(orderIds)].sort()) {
      const order = await lockOrder(tx, companyId, id);
      if (order.assignedToMembershipId === membershipId) continue;
      await tx.order.update({ where: { id }, data: { assignedToMembershipId: membershipId } });
      await tx.orderHistory.create({
        data: {
          companyId, orderId: id, actorMembershipId: context.membership.id, event: "ASSIGNED", origin: "MERCHANT",
          idempotencyKey: randomUUID(), note: membershipId ? "Commande affectée à un agent." : "Affectation retirée.",
        },
      });
      updated++;
    }
    return { updated };
  });
}

type TransitionActor = { actorMembershipId: string | null; origin: HistoryOrigin; note: string | null };

export async function transitionConfirmation(tx: Prisma.TransactionClient, companyId: string, orderId: string,
  target: ConfirmationStatus, actor: TransitionActor) {
  const order = await lockOrder(tx, companyId, orderId);
  if (actor.origin === "AGENT" && order.assignedToMembershipId !== actor.actorMembershipId) {
    throw new AccessError(404, "Commande inaccessible.");
  }
  const from = order.confirmationStatus;
  if (from === target) return { status: from, changed: false };
  if (!canConfirm(from, target)) throw new AccessError(409, "Transition de confirmation interdite.");
  await tx.order.update({ where: { id: orderId }, data: { confirmationStatus: target } });
  await tx.orderHistory.create({
    data: {
      companyId, orderId, ...actor, event: "CONFIRMATION_CHANGED", idempotencyKey: `confirmation:${target}`,
      previousConfirmation: from, nextConfirmation: target,
    },
  });
  const scope = { companyId, storeId: order.storeId, orderId };
  if (target === "PENDING") await enqueueRules(tx, scope, "NO_ANSWER");
  else {
    await cancelUnanswered(tx, companyId, orderId);
    if (target === "NO_ANSWER") await notifyMerchants(tx, companyId, orderId, "ORDER_NO_ANSWER");
    if (target === "CONFIRMED" || target === "CANCELLED") {
      await enqueueRules(tx, scope, target === "CONFIRMED" ? "ORDER_CONFIRMED" : "ORDER_CANCELLED");
    }
  }
  return { status: target, changed: true };
}

// The shipping service records the shipment in the same transaction before calling this transition.
export async function transitionDelivery(tx: Prisma.TransactionClient, companyId: string, orderId: string,
  target: DeliveryStatus, actor: TransitionActor, options: { expected?: DeliveryStatus; correction?: boolean } = {}) {
  const order = await lockOrder(tx, companyId, orderId);
  const from = order.deliveryStatus;
  if (options.expected && options.expected !== from) throw new AccessError(409, "Le statut a changé. Actualisez la commande.");
  if (from === target && !options.correction) return { status: from, changed: false };
  if (options.correction && (actor.origin !== "MERCHANT" || !actor.actorMembershipId || !actor.note?.trim() || actor.note.length > 500)) {
    throw new AccessError(400, "Un motif de correction est obligatoire.");
  }
  if (options.correction && order.collectedAmount !== null) {
    throw new AccessError(409, "Une collecte COD est déjà enregistrée pour cette commande.");
  }
  if (!deliveryTargets(from, options.correction).includes(target) || order.confirmationStatus !== "CONFIRMED" || !order.shipment || actor.origin === "AGENT") {
    throw new AccessError(409, "Transition de livraison interdite.");
  }
  await tx.order.update({ where: { id: orderId }, data: { deliveryStatus: target } });
  if (from === "IN_TRANSIT") {
    await tx.shipment.updateMany({ where: { companyId, orderId, driverLocationSession: { not: null } }, data: clearedDriverLocation });
  }
  await tx.orderHistory.create({
    data: {
      companyId, orderId, ...actor, event: options.correction ? "DELIVERY_CORRECTED" : "DELIVERY_CHANGED", idempotencyKey: randomUUID(),
      previousDelivery: from, nextDelivery: target,
    },
  });
  if (target === "DELIVERED") await enqueueRules(tx, { companyId, storeId: order.storeId, orderId }, "ORDER_DELIVERED");
  return { status: target, changed: true };
}

export function phoneDecision(actor: Actor, companyId: string, orderId: string, body: Record<string, unknown>) {
  return tenantAccess(actor, companyId, ["MERCHANT", "AGENT"], async (tx, { membership }) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM public."Membership" WHERE "companyId" = ${companyId} AND id = ${membership.id}
        AND active AND role = ${membership.role}::public."MembershipRole" FOR SHARE`;
    if (!rows.length) throw new AccessError(404, "Accès à la commande révoqué.");
    const { status, note } = body;
    if (status !== "CONFIRMED" && status !== "CANCELLED" && status !== "NO_ANSWER") throw new AccessError(400, "Décision invalide.");
    if (typeof note !== "string" || !note.trim() || note.length > 500) {
      throw new AccessError(400, "Saisissez une note d’appel de 1 à 500 caractères.");
    }
    return transitionConfirmation(tx, companyId, orderId, status, {
      actorMembershipId: membership.id, origin: membership.role === "AGENT" ? "AGENT" : "MERCHANT", note: note.trim(),
    });
  });
}
