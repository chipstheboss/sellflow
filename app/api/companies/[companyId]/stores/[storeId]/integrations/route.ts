import { privateApi, readJson } from "@/lib/auth/api";
import { integrationOverview, simulateShopify } from "@/services/integrations";

type Context = { params: Promise<{ companyId: string; storeId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { companyId, storeId } = await params;
  return privateApi(request, (actor) => integrationOverview(actor, companyId, storeId));
}

export async function POST(request: Request, { params }: Context) {
  const { companyId, storeId } = await params;
  return privateApi(request, async (actor) => simulateShopify(actor, companyId, storeId, await readJson(request)));
}
