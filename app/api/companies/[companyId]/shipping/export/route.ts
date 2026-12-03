import { privateApi, readJson } from "@/lib/auth/api";
import { exportShipments } from "@/services/shipping";

export function POST(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, async (actor) => exportShipments(actor, params.companyId, (await readJson(request)).orderIds));
}
