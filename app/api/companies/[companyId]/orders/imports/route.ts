import { privateApi, readJson } from "@/lib/auth/api";
import { importOrders, recentImports } from "@/services/order-import";

export const dynamic = "force-dynamic";

export async function GET(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, (actor) => recentImports(actor, params.companyId));
}

export async function POST(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return importOrders(actor, params.companyId, body);
  });
}
