import { privateApi, readJson } from "@/lib/auth/api";
import { orderDetails } from "@/services/order-access";
import { updateOrder } from "@/services/orders";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string; orderId: string } }) {
  return privateApi(request, (actor) => orderDetails(actor, params.companyId, params.orderId));
}

export function PATCH(request: Request, { params }: { params: { companyId: string; orderId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return updateOrder(actor, params.companyId, params.orderId, body);
  });
}
