import { privateApi, readJson } from "@/lib/auth/api";
import { recordShipment, updateShipmentStatus } from "@/services/shipping";

type Context = { params: { companyId: string; orderId: string } };

export function POST(request: Request, { params }: Context) {
  return privateApi(request, async (actor) => recordShipment(actor, params.companyId, params.orderId, await readJson(request)));
}

export function PATCH(request: Request, { params }: Context) {
  return privateApi(request, async (actor) => updateShipmentStatus(actor, params.companyId, params.orderId, await readJson(request)));
}
