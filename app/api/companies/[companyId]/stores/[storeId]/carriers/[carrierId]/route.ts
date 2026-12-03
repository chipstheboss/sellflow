import { privateApi, readJson } from "@/lib/auth/api";
import { updateCarrier } from "@/services/management";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  props: { params: Promise<{ companyId: string; storeId: string; carrierId: string }> }
) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return updateCarrier(actor, params.companyId, params.storeId, params.carrierId, body);
  });
}
