import { privateApi } from "@/lib/auth/api";
import { customerList } from "@/services/order-access";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, (actor) => customerList(actor, params.companyId));
}
