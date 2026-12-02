import { privateApi, readJson } from "@/lib/auth/api";
import { phoneDecision } from "@/services/orders";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: { companyId: string; orderId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return phoneDecision(actor, params.companyId, params.orderId, body);
  });
}
