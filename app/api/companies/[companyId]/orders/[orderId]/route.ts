import { privateApi, readJson } from "@/lib/auth/api";
import { orderDetails } from "@/services/order-access";
import { updateOrder } from "@/services/orders";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  props: { params: Promise<{ companyId: string; orderId: string }> }
) {
  const params = await props.params;
  return privateApi(request, (actor) => orderDetails(actor, params.companyId, params.orderId));
}

export async function PATCH(
  request: Request,
  props: { params: Promise<{ companyId: string; orderId: string }> }
) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return updateOrder(actor, params.companyId, params.orderId, body);
  });
}
