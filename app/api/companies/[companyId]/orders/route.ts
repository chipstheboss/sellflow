import { privateApi, readJson } from "@/lib/auth/api";
import { orderList } from "@/services/order-access";
import { createOrder } from "@/services/orders";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, (actor) => orderList(actor, params.companyId, undefined, Object.fromEntries(new URL(request.url).searchParams)));
}

export function POST(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return createOrder(actor, params.companyId, body);
  });
}
