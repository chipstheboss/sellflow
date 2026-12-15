import { AccessError, requirePlatformAdmin } from "@/lib/auth/access";
import { privateApi, readJson } from "@/lib/auth/api";
import { identityDb } from "@/repositories/identity";

export async function PATCH(request: Request, { params }: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await params;
  return privateApi(request, async (actor) => {
    requirePlatformAdmin(actor);
    const { decision } = await readJson(request);
    if (decision !== "APPROVED" && decision !== "REJECTED") throw new AccessError(400, "Décision invalide.");
    const [result] = await identityDb().$queryRaw<{ updated: boolean }[]>`
      SELECT public.sellflow_review_storefront(${actor.id}, ${companyId}, ${decision}::public."StorefrontApproval") AS updated`;
    if (!result?.updated) throw new AccessError(409, "Cet espace est introuvable, suspendu ou déjà approuvé.");
    return { storefrontApproval: decision };
  });
}
