import { privateApi } from "@/lib/auth/api";
import { messageLog } from "@/services/message-log";

export const dynamic = "force-dynamic";
export function GET(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, (actor) => messageLog(actor, params.companyId, Object.fromEntries(new URL(request.url).searchParams)));
}
