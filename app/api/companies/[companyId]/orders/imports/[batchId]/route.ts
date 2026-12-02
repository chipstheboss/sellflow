import { privateApi } from "@/lib/auth/api";
import { importReport } from "@/services/order-import";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string; batchId: string } }) {
  return privateApi(request, (actor) => importReport(actor, params.companyId, params.batchId));
}
