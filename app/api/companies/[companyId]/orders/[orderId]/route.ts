import { privateApi } from "@/lib/auth/api";
import { orderDetails } from "@/services/order-access";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string; orderId: string } }) {
  return privateApi(request, (actor) => orderDetails(actor, params.companyId, params.orderId));
}
