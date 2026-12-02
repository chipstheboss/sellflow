import { privateApi, readJson } from "@/lib/auth/api";
import { updateCarrier } from "@/services/management";

export const dynamic = "force-dynamic";

export function PATCH(request: Request, { params }: { params: { companyId: string; storeId: string; carrierId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return updateCarrier(actor, params.companyId, params.storeId, params.carrierId, body);
  });
}
