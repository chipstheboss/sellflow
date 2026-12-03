import { privateApi } from "@/lib/auth/api";
import { financeOrder } from "@/services/finance";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string; orderId: string } }) {
  return privateApi(request, (actor) => financeOrder(actor, params.companyId, params.orderId));
}
