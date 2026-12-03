import { privateApi, readJson } from "@/lib/auth/api";
import { changeCompanyStatus } from "@/services/accounts";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return changeCompanyStatus(actor, params.companyId, body.status);
  });
}
