import { privateApi, readJson } from "@/lib/auth/api";
import { importOrders, recentImports } from "@/services/order-import";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, (actor) => recentImports(actor, params.companyId));
}

export function POST(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return importOrders(actor, params.companyId, body);
  });
}
