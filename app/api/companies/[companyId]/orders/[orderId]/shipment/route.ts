import { privateApi, readJson } from "@/lib/auth/api";
import { recordShipment, updateShipmentStatus } from "@/services/shipping";
import { requestCarrierCreation, requestCarrierStatus } from "@/services/integrations";

type Context = { params: Promise<{ companyId: string; orderId: string }> };

export async function POST(request: Request, props: Context) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return body.integrated === true ? requestCarrierCreation(actor, params.companyId, params.orderId, body)
      : recordShipment(actor, params.companyId, params.orderId, body);
  });
}

export async function PATCH(request: Request, props: Context) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return body.integrated === true ? requestCarrierStatus(actor, params.companyId, params.orderId, body)
      : updateShipmentStatus(actor, params.companyId, params.orderId, body);
  });
}
