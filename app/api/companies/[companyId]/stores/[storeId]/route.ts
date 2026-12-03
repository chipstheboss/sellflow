import { privateApi, readJson } from "@/lib/auth/api";
import { storeSettings, updateStore } from "@/services/management";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  props: { params: Promise<{ companyId: string; storeId: string }> }
) {
  const params = await props.params;
  return privateApi(request, (actor) => storeSettings(actor, params.companyId, params.storeId));
}

export async function PATCH(
  request: Request,
  props: { params: Promise<{ companyId: string; storeId: string }> }
) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return updateStore(actor, params.companyId, params.storeId, body);
  });
}
