import { privateApi } from "@/lib/auth/api";
import { readSmsPreview } from "@/services/confirmation-send";

export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: { companyId: string; orderId: string; messageId: string } }) {
  return privateApi(request, (actor) => readSmsPreview(actor, params.companyId, params.orderId, params.messageId));
}
