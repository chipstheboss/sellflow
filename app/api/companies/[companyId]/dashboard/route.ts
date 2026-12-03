import { privateApi } from "@/lib/auth/api";
import { dashboard } from "@/services/dashboard";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, (actor) => dashboard(actor, params.companyId, Object.fromEntries(new URL(request.url).searchParams)));
}
