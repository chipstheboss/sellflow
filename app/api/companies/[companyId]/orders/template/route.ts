import { privateApi } from "@/lib/auth/api";
import { tenantAccess } from "@/lib/auth/access";
import { csvTemplate } from "@/lib/orders/csv";

export const dynamic = "force-dynamic";

export async function GET(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, (actor) => tenantAccess(actor, params.companyId, ["MERCHANT"], async () => new Response(csvTemplate(), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="sellflow-commandes.csv"' },
  })));
}
