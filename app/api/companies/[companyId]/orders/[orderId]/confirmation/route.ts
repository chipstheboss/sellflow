import { privateApi } from "@/lib/auth/api";
import { readJournal, requestConfirmation } from "@/services/confirmation-send";

export const dynamic = "force-dynamic";
type Context = { params: { companyId: string; orderId: string } };

export function GET(request: Request, { params }: Context) {
  return privateApi(request, (actor) => readJournal(actor, params.companyId, params.orderId));
}

export function POST(request: Request, { params }: Context) {
  return privateApi(request, (actor) => requestConfirmation(actor, params.companyId, params.orderId));
}
