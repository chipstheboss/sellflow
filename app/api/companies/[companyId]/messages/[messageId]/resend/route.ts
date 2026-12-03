import { privateApi, readJson } from "@/lib/auth/api";
import { scheduleResend } from "@/services/message-log";

export function POST(request: Request, { params }: { params: { companyId: string; messageId: string } }) {
  return privateApi(request, async (actor) => scheduleResend(actor, params.companyId, params.messageId, await readJson(request)));
}
