import { privateApi } from "@/lib/auth/api";
import { notifications } from "@/services/automation-settings";

export const dynamic = "force-dynamic";
export async function GET(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, (actor) => notifications(actor, params.companyId));
}
