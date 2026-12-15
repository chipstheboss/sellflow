import { Prisma, type MembershipRole } from "@prisma/client";
import { isMembershipRole } from "@/lib/auth/roles";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { identityDb } from "@/repositories/identity";
import { booleanField, parseCarrier, parseStore, parseTemplate, textField } from "./management-validation";
import { initializeRules } from "./automation-intents";

type Body = Record<string, unknown>;
type Member = { id: string; name: string | null; email: string | null; role: MembershipRole; active: boolean; isSelf: boolean };

function merchant<T>(actor: Actor, companyId: string, fn: (tx: Prisma.TransactionClient) => Promise<T>) {
  return tenantAccess(actor, companyId, ["MERCHANT"], fn);
}

export function companySettings(actor: Actor, companyId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx, { company }) => {
    const stores = await tx.store.findMany({
      where: { companyId }, select: { id: true, name: true, city: true, active: true, _count: { select: { orders: true } } },
      orderBy: [{ active: "desc" }, { name: "asc" }, { id: "asc" }],
    });
    const members = await identityDb().$queryRaw<Member[]>`SELECT * FROM public.sellflow_list_team(${actor.id}, ${companyId})`;
    const invitations = await tx.invitation.findMany({
      where: { companyId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, email: true, role: true, expiresAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
    return { company, stores, members, invitations };
  });
}

export async function renameCompany(actor: Actor, companyId: string, body: Body) {
  // The database verifies the actor again under the company lock.
  await merchant(actor, companyId, async () => undefined);
  const name = textField(body.name, "Le nom de l’entreprise", 2, 100);
  const [result] = await identityDb().$queryRaw<{ updated: boolean }[]>`
    SELECT public.sellflow_rename_company(${actor.id}, ${companyId}, ${name}) AS updated`;
  if (!result?.updated) throw new AccessError(404, "Espace inaccessible.");
  return { name };
}

export async function manageMember(actor: Actor, companyId: string, membershipId: string, body: Body) {
  await merchant(actor, companyId, async () => undefined);
  if (body.role !== undefined && !isMembershipRole(body.role)) throw new AccessError(400, "Rôle invalide.");
  const active = body.active === undefined ? null : booleanField(body.active);
  const role = body.role ?? null;
  if (role === null && active === null) throw new AccessError(400, "Indiquez un rôle ou un statut.");
  const [result] = await identityDb().$queryRaw<{ status: string }[]>`
    SELECT public.sellflow_manage_member(${actor.id}, ${companyId}, ${membershipId}, ${role}::public."MembershipRole", ${active}) AS status`;
  if (result?.status === "SELF") throw new AccessError(409, "Votre propre rôle et votre accès sont protégés.");
  if (result?.status === "LAST_MERCHANT") throw new AccessError(409, "Conservez au moins un commerçant actif.");
  if (result?.status !== "OK") throw new AccessError(404, "Membre introuvable.");
  return { updated: true };
}

export function revokeInvitation(actor: Actor, companyId: string, invitationId: string) {
  return merchant(actor, companyId, async (tx) => {
    const result = await tx.invitation.updateMany({
      where: { id: invitationId, companyId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { revokedAt: new Date() },
    });
    if (!result.count) throw new AccessError(404, "Invitation en attente introuvable.");
    return { revoked: true };
  });
}

async function requireStore(tx: Prisma.TransactionClient, companyId: string, id: string) {
  const where = { companyId_id: { companyId, id } };
  const store = await tx.store.findUnique({ where, select: { id: true } });
  if (!store) throw new AccessError(404, "Boutique introuvable.");
  return where;
}

export function storeSettings(actor: Actor, companyId: string, storeId: string) {
  return merchant(actor, companyId, async (tx) => {
    const store = await tx.store.findUnique({
      where: { companyId_id: { companyId, id: storeId } },
      include: {
        carriers: { orderBy: [{ active: "desc" }, { name: "asc" }, { id: "asc" }] },
        templates: { orderBy: [{ channel: "asc" }, { kind: "asc" }] },
      },
    });
    if (!store) throw new AccessError(404, "Boutique introuvable.");
    return store;
  });
}

export function createStore(actor: Actor, companyId: string, body: Body) {
  return merchant(actor, companyId, async (tx) => {
    const store = await tx.store.create({ data: { companyId, ...parseStore(body) }, select: { id: true } });
    await initializeRules(tx, companyId, store.id);
    return store;
  });
}

export function updateStore(actor: Actor, companyId: string, storeId: string, body: Body) {
  return merchant(actor, companyId, async (tx) => {
    const where = await requireStore(tx, companyId, storeId);
    return tx.store.update({
      where, data: "active" in body ? { active: booleanField(body.active) } : parseStore(body),
      select: { id: true, active: true },
    });
  });
}

async function carrierWrite<T>(write: () => Promise<T>) {
  try {
    return await write();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AccessError(409, "Un transporteur porte déjà ce nom dans cette boutique.");
    }
    throw error;
  }
}

export function createCarrier(actor: Actor, companyId: string, storeId: string, body: Body) {
  return merchant(actor, companyId, async (tx) => {
    await requireStore(tx, companyId, storeId);
    return carrierWrite(() => tx.carrier.create({ data: { companyId, storeId, ...parseCarrier(body) } }));
  });
}

export function updateCarrier(actor: Actor, companyId: string, storeId: string, carrierId: string, body: Body) {
  return merchant(actor, companyId, async (tx) => {
    const where = { companyId_storeId_id: { companyId, storeId, id: carrierId } };
    const existing = await tx.carrier.findUnique({ where, select: { id: true } });
    if (!existing) throw new AccessError(404, "Transporteur introuvable.");
    const data = "name" in body ? parseCarrier({ ...body, active: undefined }) : { active: booleanField(body.active) };
    // Profile edits must not re-enable an inactive carrier.
    if ("name" in data) {
      const { name, websiteUrl, trackingUrlTemplate, notes } = data;
      return carrierWrite(() => tx.carrier.update({ where, data: { name, websiteUrl, trackingUrlTemplate, notes } }));
    }
    return tx.carrier.update({ where, data });
  });
}

export function saveTemplate(actor: Actor, companyId: string, storeId: string, channel: string, kind: string, body: Body) {
  return merchant(actor, companyId, async (tx) => {
    await requireStore(tx, companyId, storeId);
    const data = parseTemplate(channel, kind, body);
    return tx.messageTemplate.upsert({
      where: { companyId_storeId_channel_kind: { companyId, storeId, channel: data.channel, kind: data.kind } },
      create: { companyId, storeId, ...data },
      update: { subject: data.subject, body: data.body },
    });
  });
}
