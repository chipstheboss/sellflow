import { privateApi, readJson } from "@/lib/auth/api";
import { merchantDeliveryLocation, publishDriverLocation } from "@/services/delivery-location";

type Context = { params: Promise<{ companyId: string; orderId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { companyId, orderId } = await params;
  return privateApi(request, (actor) => merchantDeliveryLocation(actor, companyId, orderId));
}

function update(action: "start" | "update" | "stop") {
  return async (request: Request, { params }: Context) => {
    const { companyId, orderId } = await params;
    return privateApi(request, async (actor) => publishDriverLocation(actor, companyId, orderId, action, await readJson(request)));
  };
}

export const POST = update("start");
export const PATCH = update("update");
export const DELETE = update("stop");
