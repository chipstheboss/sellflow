import { privateApi } from "@/lib/auth/api";
import { carrierCopy } from "@/services/shipping";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string; orderId: string } }) {
  return privateApi(request, (actor) => carrierCopy(actor, params.companyId, params.orderId));
}
