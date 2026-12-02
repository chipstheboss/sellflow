import { privateApi, readJson } from "@/lib/auth/api";
import { companySettings, renameCompany } from "@/services/management";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, (actor) => companySettings(actor, params.companyId));
}

export function PATCH(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return renameCompany(actor, params.companyId, body);
  });
}
