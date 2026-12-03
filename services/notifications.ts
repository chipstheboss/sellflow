import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";

export function notificationCenter(actor: Actor, companyId: string, filters: { unread?: string; page?: string } = {}) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx, { membership }) => {
    const scope = { companyId, recipientMembershipId: membership.id };
    const where = { ...scope, ...(filters.unread === "1" ? { readAt: null } : {}) };
    const unread = await tx.notification.count({ where: { ...scope, readAt: null } });
    const total = filters.unread === "1" ? unread : await tx.notification.count({ where });
    const pages = Math.max(1, Math.ceil(total / 20));
    const page = Math.min(pages, /^\d{1,8}$/.test(filters.page ?? "") ? Math.max(1, Number(filters.page)) : 1);
    const items = await tx.notification.findMany({
      where, select: { id: true, type: true, readAt: true, createdAt: true, order: { select: { id: true, reference: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 20, skip: (page - 1) * 20,
    });
    return { unread, items, page, pages };
  });
}

export function unreadNotifications(actor: Actor, companyId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], (tx, { membership }) =>
    tx.notification.count({ where: { companyId, recipientMembershipId: membership.id, readAt: null } }));
}

export function readNotifications(actor: Actor, companyId: string, body: Record<string, unknown>) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx, { membership }) => {
    const { id, all } = body;
    if (!(all === true && id === undefined) && !(typeof id === "string" && id && all === undefined)) {
      throw new AccessError(400, "Sélection de notification invalide.");
    }
    const where = { companyId, recipientMembershipId: membership.id, id: typeof id === "string" ? id : undefined };
    if (id && !await tx.notification.findFirst({ where, select: { id: true } })) {
      throw new AccessError(404, "Notification introuvable.");
    }
    const result = await tx.notification.updateMany({ where: { ...where, readAt: null }, data: { readAt: new Date() } });
    return { updated: result.count };
  });
}
