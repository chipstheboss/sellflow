import { privateApi } from "@/lib/auth/api";
import { financeOrder } from "@/services/finance";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  props: { params: Promise<{ companyId: string; orderId: string }> }
) {
  const params = await props.params;
  return privateApi(request, (actor) => financeOrder(actor, params.companyId, params.orderId));
}
