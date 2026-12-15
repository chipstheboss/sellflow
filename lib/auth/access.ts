import type { CompanyStatus, MembershipRole, Prisma } from "@prisma/client";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { identityDb } from "@/repositories/identity";
import { withCompany } from "@/repositories/database";
import { authOptions } from "./options";

export class AccessError extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404 | 409 | 429 | 502, message: string) {
    super(message);
  }
}

export async function getActor() {
  if (!process.env.NEXTAUTH_SECRET) return null;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return identityDb().user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, emailVerified: true, isPlatformAdmin: true, registrationRole: true },
  });
}

export type Actor = NonNullable<Awaited<ReturnType<typeof getActor>>>;
export type TenantContext = { company: { id: string; name: string }; membership: { id: string; role: MembershipRole } };

export async function requireActor() {
  const actor = await getActor();
  if (!actor) throw new AccessError(401, "Connexion requise.");
  return actor;
}

export function requirePlatformAdmin(actor: Actor) {
  if (!actor.isPlatformAdmin) throw new AccessError(403, "Accès administrateur requis.");
}

export function membershipsFor(actor: Actor) {
  return identityDb().$queryRaw<{
    companyId: string; name: string; role: MembershipRole; status: CompanyStatus; active: boolean;
  }[]>`SELECT * FROM public.sellflow_memberships(${actor.id})`;
}

export function rolePath(companyId: string, role: MembershipRole) {
  const segment = { MERCHANT: "espace", AGENT: "agent", DRIVER: "livreur" }[role];
  return `/${segment}/${encodeURIComponent(companyId)}`;
}

export async function landingPath(actor: Actor) {
  if (actor.isPlatformAdmin) return "/administration";
  const memberships = await membershipsFor(actor);
  if (memberships.length === 0) {
    if (actor.registrationRole === "CLIENT") return "/boutiques";
    if (actor.registrationRole === "DRIVER") return "/rejoindre";
    return "/demarrage";
  }
  const active = memberships.filter(({ active, status }) => active && status === "ACTIVE");
  if (active.length === 1) return rolePath(active[0].companyId, active[0].role);
  return "/espaces";
}

export async function tenantAccess<T>(
  actor: Actor, companyId: string, roles: readonly MembershipRole[],
  action: (tx: Prisma.TransactionClient, context: TenantContext) => Promise<T>,
) {
  if (actor.isPlatformAdmin) throw new AccessError(403, "Accès aux données commerçantes interdit.");
  return withCompany(companyId, async (tx) => {
    const company = await tx.company.findUnique({ where: { id: companyId }, select: { id: true, name: true, status: true } });
    const membership = await tx.membership.findUnique({
      where: { companyId_userId: { companyId, userId: actor.id } },
      select: { id: true, role: true, active: true },
    });
    // RLS masks membership rows on suspension. Return the same response as for
    // an unknown tenant so its existence cannot be inferred by a third party.
    if (!company || company.status !== "ACTIVE" || !membership?.active || !roles.includes(membership.role)) {
      throw new AccessError(404, "Espace inaccessible.");
    }
    return action(tx, { company, membership });
  });
}

export async function privatePage<T>(path: string, action: (actor: Actor) => Promise<T>): Promise<T> {
  const actor = await getActor();
  if (!actor) redirect(`/connexion?next=${encodeURIComponent(path)}`);
  try {
    return await action(actor);
  } catch (error) {
    if (error instanceof AccessError) notFound();
    throw error;
  }
}
