import { privateApi, readJson } from "@/lib/auth/api";
import { companySettings, renameCompany } from "@/services/management";

export const dynamic = "force-dynamic";

export async function GET(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, (actor) => companySettings(actor, params.companyId));
}

export async function PATCH(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return renameCompany(actor, params.companyId, body);
  });
}
