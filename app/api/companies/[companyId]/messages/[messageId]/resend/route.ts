import { privateApi, readJson } from "@/lib/auth/api";
import { scheduleResend } from "@/services/message-log";

export async function POST(
  request: Request,
  props: { params: Promise<{ companyId: string; messageId: string }> }
) {
  const params = await props.params;
  return privateApi(request, async (actor) => scheduleResend(actor, params.companyId, params.messageId, await readJson(request)));
}
