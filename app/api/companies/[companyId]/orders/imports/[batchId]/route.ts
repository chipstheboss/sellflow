import { privateApi } from "@/lib/auth/api";
import { importReport } from "@/services/order-import";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  props: { params: Promise<{ companyId: string; batchId: string }> }
) {
  const params = await props.params;
  return privateApi(request, (actor) => importReport(actor, params.companyId, params.batchId));
}
