import { privateApi, readJson } from "@/lib/auth/api";
import { recordShipment, updateShipmentStatus } from "@/services/shipping";

type Context = { params: Promise<{ companyId: string; orderId: string }> };

export async function POST(request: Request, props: Context) {
  const params = await props.params;
  return privateApi(request, async (actor) => recordShipment(actor, params.companyId, params.orderId, await readJson(request)));
}

export async function PATCH(request: Request, props: Context) {
  const params = await props.params;
  return privateApi(request, async (actor) => updateShipmentStatus(actor, params.companyId, params.orderId, await readJson(request)));
}
