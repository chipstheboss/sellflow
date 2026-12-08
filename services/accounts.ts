import type { CompanyStatus, MembershipRole } from "@prisma/client";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { AccessError, requirePlatformAdmin, rolePath, tenantAccess, type Actor } from "@/lib/auth/access";
import { identityDb } from "@/repositories/identity";
import { createMailTransport } from "@/lib/mail";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createCompany(actor: Actor, name: unknown) {
  if (actor.isPlatformAdmin) throw new AccessError(403, "Création commerçante interdite.");
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
    throw new AccessError(400, "Saisissez un nom de 2 à 100 caractères.");
  }
  const id = randomUUID();
  const slug = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  const [result] = await identityDb().$queryRaw<{ id: string | null }[]>`
    SELECT public.sellflow_create_company(${actor.id}, ${id}, ${randomUUID()}, ${name.trim()}, ${(slug || "entreprise") + "-" + id}) AS id`;
  if (!result?.id) throw new AccessError(409, "Ce compte appartient déjà à un espace.");
  return { path: rolePath(result.id, "MERCHANT") };
}

export async function inviteMember(actor: Actor, companyId: string, value: unknown, requestedRole: unknown) {
  if (typeof value !== "string" || value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
    throw new AccessError(400, "Adresse e-mail invalide.");
  }
  if (requestedRole !== "AGENT" && requestedRole !== "MERCHANT") throw new AccessError(400, "Rôle invalide.");
  const email = value.trim().toLowerCase();
  const token = randomBytes(32).toString("base64url");
  const link = new URL("/invitation", process.env.NEXTAUTH_URL);
  link.hash = token;
  const invitation = await tenantAccess(actor, companyId, ["MERCHANT"], async (tx, { company, membership }) => {
    const row = await tx.invitation.create({
      data: {
        companyId, invitedByMembershipId: membership.id, email, role: requestedRole,
        tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 72 * 3600000),
      },
      select: { id: true },
    });
    return { id: row.id, company: company.name };
  });
  try {
    await createMailTransport().sendMail({
      from: process.env.INVITATION_FROM || process.env.SMTP_FROM || "SellFlow <invitations@sellflow.example.test>",
      to: email,
      subject: `Invitation SellFlow · ${invitation.company}`,
      text: `Vous êtes invité à rejoindre ${invitation.company} sur SellFlow. Connectez-vous avec ${email} et acceptez l’invitation dans les 72 heures.\n\n${link.href}`,
    });
    return { delivered: true };
  } catch {
    // The link is shown only to the authorized merchant. The SMTP provider may
    // have accepted the message before returning an error.
    return { delivered: false, link: link.href };
  }
}

export async function acceptInvitation(actor: Actor, token: unknown) {
  if (actor.isPlatformAdmin) throw new AccessError(403, "Compte de plateforme incompatible.");
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new AccessError(404, "Invitation introuvable.");
  const [member] = await identityDb().$queryRaw<{ companyId: string; role: MembershipRole }[]>`
    SELECT * FROM public.sellflow_accept_invitation(${actor.id}, ${hashToken(token)}, ${randomUUID()})`;
  if (!member) throw new AccessError(404, "Invitation expirée, révoquée ou destinée à un autre compte Google.");
  return { path: rolePath(member.companyId, member.role) };
}

export function platformCompanies(actor: Actor) {
  requirePlatformAdmin(actor);
  return identityDb().$queryRaw<{ id: string; name: string; status: CompanyStatus; createdAt: Date }[]>`
    SELECT * FROM public.sellflow_admin_companies(${actor.id})`;
}

export async function changeCompanyStatus(actor: Actor, companyId: string, status: unknown) {
  requirePlatformAdmin(actor);
  if (status !== "ACTIVE" && status !== "SUSPENDED") throw new AccessError(400, "Statut invalide.");
  const [result] = await identityDb().$queryRaw<{ updated: boolean }[]>`
    SELECT public.sellflow_set_company_status(${actor.id}, ${companyId}, ${status}::public."CompanyStatus") AS updated`;
  if (!result?.updated) throw new AccessError(404, "Espace inconnu.");
  return { status };
}
