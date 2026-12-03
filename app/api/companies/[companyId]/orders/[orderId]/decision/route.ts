import { privateApi, readJson } from "@/lib/auth/api";
import { phoneDecision } from "@/services/orders";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  props: { params: Promise<{ companyId: string; orderId: string }> }
) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return phoneDecision(actor, params.companyId, params.orderId, body);
  });
}
