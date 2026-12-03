import { privateApi } from "@/lib/auth/api";
import { notifications } from "@/services/automation-settings";

export const dynamic = "force-dynamic";
export function GET(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, (actor) => notifications(actor, params.companyId));
}
