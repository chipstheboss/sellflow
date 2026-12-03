import { privateApi } from "@/lib/auth/api";
import { dashboard } from "@/services/dashboard";

export const dynamic = "force-dynamic";

export async function GET(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, (actor) => dashboard(actor, params.companyId, Object.fromEntries(new URL(request.url).searchParams)));
}
