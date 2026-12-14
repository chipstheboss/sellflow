import { privateApi } from "@/lib/auth/api";
import { dashboard, dashboardCsv } from "@/services/dashboard";

export const dynamic = "force-dynamic";

export async function GET(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  const filters = Object.fromEntries(new URL(request.url).searchParams);
  return privateApi(request, async (actor) => {
    const data = await dashboard(actor, params.companyId, filters);
    return filters.format === "csv" ? dashboardCsv(data) : data;
  });
}
