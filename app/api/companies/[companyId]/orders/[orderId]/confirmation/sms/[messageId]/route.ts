import { privateApi } from "@/lib/auth/api";
import { readSmsPreview } from "@/services/confirmation-send";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  props: { params: Promise<{ companyId: string; orderId: string; messageId: string }> }
) {
  const params = await props.params;
  return privateApi(request, (actor) => readSmsPreview(actor, params.companyId, params.orderId, params.messageId));
}
