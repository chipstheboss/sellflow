import { privateApi } from "@/lib/auth/api";
import { financeExport } from "@/services/finance";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, (actor) => financeExport(actor, params.companyId, Object.fromEntries(new URL(request.url).searchParams)));
}
