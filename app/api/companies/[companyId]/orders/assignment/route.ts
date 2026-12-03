import { privateApi, readJson } from "@/lib/auth/api";
import { assignOrders } from "@/services/orders";

export const dynamic = "force-dynamic";

export async function POST(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return assignOrders(actor, params.companyId, body.orderIds, body.membershipId);
  });
}
