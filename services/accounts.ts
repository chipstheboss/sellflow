import type { CompanyStatus, MembershipRole } from "@prisma/client";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { AccessError, requirePlatformAdmin, rolePath, tenantAccess, type Actor } from "@/lib/auth/access";
import { identityDb } from "@/repositories/identity";
import { isMembershipRole, membershipRoles } from "@/lib/auth/roles";
import { createMailTransport } from "@/lib/mail";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createCompany(actor: Actor, name: unknown) {
  if (actor.isPlatformAdmin || (actor.registrationRole && actor.registrationRole !== "SELLER")) {
    throw new AccessError(403, "Création commerçante réservée aux comptes vendeurs.");
  }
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
  if (!isMembershipRole(requestedRole)) throw new AccessError(400, "Rôle invalide.");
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
    const role = membershipRoles[requestedRole];
    const local = link.hostname === "localhost" || link.hostname === "127.0.0.1";
    const instructions = local ? " Ouvrez le lien depuis l’ordinateur sur lequel SellFlow est lancé." : "";
    const result = await createMailTransport().sendMail({
      from: process.env.INVITATION_FROM || process.env.SMTP_FROM || process.env.SMTP_USER || "SellFlow <invitations@sellflow.example.test>",
      to: email,
      subject: `Invitation SellFlow · ${invitation.company} · ${role}`,
      text: [
        `L’équipe ${invitation.company} vous invite à la rejoindre avec le rôle ${role}.`,
        `Connectez-vous avec votre compte SellFlow associé à ${email} et choisissez « Accepter l’invitation ».${instructions}`,
        link.href,
        "Ce lien expire dans 72 heures. Vous pouvez ignorer ce message si l’invitation ne vous concerne pas.",
      ].join("\n\n"),
    });
    const accepted = result.accepted.some((recipient) => recipient.toLowerCase() === email);
    console.info("SellFlow SMTP invitation", { invitationId: invitation.id, accepted, messageId: result.messageId });
    if (accepted) return { delivered: true };
  } catch (error) {
    const responseCode = (error as { responseCode?: unknown } | null)?.responseCode;
    console.warn("SellFlow SMTP invitation unconfirmed", {
      invitationId: invitation.id, responseCode: typeof responseCode === "number" ? responseCode : undefined,
    });
  }
  return { delivered: false, link: link.href };
}

export async function acceptInvitation(actor: Actor, token: unknown) {
  if (actor.isPlatformAdmin) throw new AccessError(403, "Compte de plateforme incompatible.");
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new AccessError(404, "Invitation introuvable.");
  const [member] = await identityDb().$queryRaw<{ companyId: string; role: MembershipRole }[]>`
    SELECT * FROM public.sellflow_accept_invitation(${actor.id}, ${hashToken(token)}, ${randomUUID()})`;
  if (!member) throw new AccessError(404, "Invitation expirée, révoquée ou destinée à une autre adresse e-mail.");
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
