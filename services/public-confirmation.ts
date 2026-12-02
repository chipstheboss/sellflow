import { prisma, withCompany } from "@/repositories/database";
import { AccessError } from "@/lib/auth/access";
import { digest, issueProof, validProof, type Decision } from "@/lib/confirmation/security";
import { lockOrder, transitionConfirmation } from "./orders";
import type { Prisma } from "@prisma/client";

type Scope = { companyId: string; orderId: string };
type OrderStatus = "TO_PROCESS" | "PENDING" | Decision | "NO_ANSWER";

function secret() {
  if (!process.env.NEXTAUTH_SECRET) throw new AccessError(502, "Confirmation temporairement indisponible.");
  return process.env.NEXTAUTH_SECRET;
}

async function tokenScope(hash: string) {
  const [row] = await prisma.$queryRaw<Scope[]>`SELECT * FROM public.sellflow_confirmation_scope(${hash})`;
  if (!row) throw new AccessError(404, "Ce lien est invalide ou n’est plus disponible.");
  return row;
}

async function checkedToken(tx: Prisma.TransactionClient, scope: Scope, hash: string, now: Date) {
  const token = await tx.confirmationToken.findFirst({
    where: { ...scope, tokenHash: hash },
    select: {
      id: true, expiresAt: true, revokedAt: true, consumedAt: true,
      order: { select: { confirmationStatus: true } },
    },
  });
  if (!token || token.revokedAt || token.expiresAt <= now) {
    throw new AccessError(404, "Ce lien est invalide ou a expiré.");
  }
  return token;
}

function finalResult(status: OrderStatus) {
  if (status === "CONFIRMED" || status === "CANCELLED" || status === "NO_ANSWER") return { kind: "result" as const, decision: status };
  return null;
}

export async function confirmationPreview(rawToken: string) {
  const hash = digest(rawToken);
  const scope = await tokenScope(hash);
  return withCompany(scope.companyId, async (tx) => {
    const token = await checkedToken(tx, scope, hash, new Date());
    const result = finalResult(token.order.confirmationStatus);
    if (result) return result;
    if (token.consumedAt) throw new AccessError(404, "Ce lien n’est plus disponible.");
    const order = await tx.order.findFirst({
      where: { id: scope.orderId, companyId: scope.companyId, confirmationStatus: { in: ["TO_PROCESS", "PENDING"] } },
      select: {
        reference: true, shippingCity: true, codAmount: true,
        items: { select: { label: true, quantity: true }, orderBy: { id: "asc" } },
      },
    });
    if (!order) {
      const current = await checkedToken(tx, scope, hash, new Date());
      return finalResult(current.order.confirmationStatus) ?? { kind: "unavailable" as const };
    }
    return { kind: "summary" as const, order: { ...order, codAmount: order.codAmount.toFixed(2) } };
  });
}

export async function chooseConfirmation(rawToken: string, decision: Decision) {
  const hash = digest(rawToken);
  const scope = await tokenScope(hash);
  return withCompany(scope.companyId, async (tx) => {
    const token = await checkedToken(tx, scope, hash, new Date());
    const result = finalResult(token.order.confirmationStatus);
    if (result) return result;
    if (token.consumedAt) throw new AccessError(404, "Ce lien n’est plus disponible.");
    return { kind: "review" as const, decision, proof: issueProof(secret(), hash, decision) };
  });
}

export async function finishConfirmation(rawToken: string, decision: Decision, proof: unknown) {
  const hash = digest(rawToken);
  if (!validProof(secret(), hash, decision, proof)) {
    throw new AccessError(400, "L’étape de validation a expiré ou est invalide. Reprenez votre choix.");
  }
  const scope = await tokenScope(hash);
  return withCompany(scope.companyId, async (tx) => {
    await lockOrder(tx, scope.companyId, scope.orderId);
    await tx.$queryRaw`
      SELECT id FROM public."ConfirmationToken"
      WHERE "companyId" = ${scope.companyId} AND "orderId" = ${scope.orderId} AND "tokenHash" = ${hash} FOR UPDATE`;
    const now = new Date();
    const token = await checkedToken(tx, scope, hash, now);
    const result = finalResult(token.order.confirmationStatus);
    if (result) return result;
    if (token.consumedAt) throw new AccessError(404, "Ce lien n’est plus disponible.");
    if (!validProof(secret(), hash, decision, proof, now.getTime())) {
      throw new AccessError(400, "L’étape de validation a expiré. Reprenez votre choix.");
    }
    await transitionConfirmation(tx, scope.companyId, scope.orderId, decision, {
      actorMembershipId: null, origin: "CUSTOMER", note: "Décision validée par lien client.",
    });
    await tx.confirmationToken.update({ where: { id: token.id }, data: { consumedAt: now } });
    return { kind: "result" as const, decision };
  });
}
