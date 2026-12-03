import { AccessError } from "@/lib/auth/access";
import { privateApi, readJson } from "@/lib/auth/api";
import { recordCollection, recordPayout } from "@/services/finance";

export async function POST(
  request: Request,
  props: { params: Promise<{ companyId: string; orderId: string; operation: string }> }
) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const action = params.operation === "collection" ? recordCollection : params.operation === "payouts" ? recordPayout : null;
    if (!action) throw new AccessError(404, "Opération indisponible.");
    return action(actor, params.companyId, params.orderId, await readJson(request));
  });
}
