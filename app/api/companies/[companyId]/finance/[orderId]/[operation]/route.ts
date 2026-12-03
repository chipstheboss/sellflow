import { AccessError } from "@/lib/auth/access";
import { privateApi, readJson } from "@/lib/auth/api";
import { recordCollection, recordPayout } from "@/services/finance";

export function POST(request: Request, { params }: { params: { companyId: string; orderId: string; operation: string } }) {
  return privateApi(request, async (actor) => {
    const action = params.operation === "collection" ? recordCollection : params.operation === "payouts" ? recordPayout : null;
    if (!action) throw new AccessError(404, "Opération indisponible.");
    return action(actor, params.companyId, params.orderId, await readJson(request));
  });
}
