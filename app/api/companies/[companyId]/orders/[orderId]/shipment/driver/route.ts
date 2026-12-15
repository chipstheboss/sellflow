import { privateApi, readJson } from "@/lib/auth/api";
import { assignDriver, updateDriverDelivery } from "@/services/driver-deliveries";

type Context = { params: Promise<{ companyId: string; orderId: string }> };

export async function PUT(request: Request, { params }: Context) {
  const { companyId, orderId } = await params;
  return privateApi(request, async (actor) => assignDriver(actor, companyId, orderId, (await readJson(request)).driverMembershipId));
}

export async function PATCH(request: Request, { params }: Context) {
  const { companyId, orderId } = await params;
  return privateApi(request, async (actor) => updateDriverDelivery(actor, companyId, orderId, await readJson(request)));
}
