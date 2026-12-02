import { privateApi, readJson } from "@/lib/auth/api";
import { assignOrders } from "@/services/orders";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return assignOrders(actor, params.companyId, body.orderIds, body.membershipId);
  });
}
