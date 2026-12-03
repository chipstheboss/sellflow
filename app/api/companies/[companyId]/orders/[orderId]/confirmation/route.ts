import { privateApi } from "@/lib/auth/api";
import { readJournal, requestConfirmation } from "@/services/confirmation-send";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ companyId: string; orderId: string }> };

export async function GET(request: Request, props: Context) {
  const params = await props.params;
  return privateApi(request, (actor) => readJournal(actor, params.companyId, params.orderId));
}

export async function POST(request: Request, props: Context) {
  const params = await props.params;
  return privateApi(request, (actor) => requestConfirmation(actor, params.companyId, params.orderId));
}
