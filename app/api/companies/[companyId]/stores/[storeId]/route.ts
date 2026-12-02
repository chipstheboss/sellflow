import { privateApi, readJson } from "@/lib/auth/api";
import { storeSettings, updateStore } from "@/services/management";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string; storeId: string } }) {
  return privateApi(request, (actor) => storeSettings(actor, params.companyId, params.storeId));
}

export function PATCH(request: Request, { params }: { params: { companyId: string; storeId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return updateStore(actor, params.companyId, params.storeId, body);
  });
}
