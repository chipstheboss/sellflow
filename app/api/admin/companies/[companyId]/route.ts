import { privateApi, readJson } from "@/lib/auth/api";
import { changeCompanyStatus } from "@/services/accounts";

export const dynamic = "force-dynamic";

export function PATCH(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return changeCompanyStatus(actor, params.companyId, body.status);
  });
}
