import { privateApi } from "@/lib/auth/api";
import { orderList } from "@/services/order-access";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, (actor) => orderList(actor, params.companyId));
}
