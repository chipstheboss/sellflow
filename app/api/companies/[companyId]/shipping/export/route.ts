import { privateApi, readJson } from "@/lib/auth/api";
import { exportShipments } from "@/services/shipping";

export async function POST(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, async (actor) => exportShipments(actor, params.companyId, (await readJson(request)).orderIds));
}
