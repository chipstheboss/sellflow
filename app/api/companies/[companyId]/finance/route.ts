import { privateApi } from "@/lib/auth/api";
import { financeList } from "@/services/finance";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, (actor) => financeList(actor, params.companyId, Object.fromEntries(new URL(request.url).searchParams)));
}
