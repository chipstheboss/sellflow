import { privateApi, readJson } from "@/lib/auth/api";
import { orderList } from "@/services/order-access";
import { createOrder } from "@/services/orders";

export const dynamic = "force-dynamic";

export async function GET(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, (actor) => orderList(actor, params.companyId, undefined, Object.fromEntries(new URL(request.url).searchParams)));
}

export async function POST(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return createOrder(actor, params.companyId, body);
  });
}
