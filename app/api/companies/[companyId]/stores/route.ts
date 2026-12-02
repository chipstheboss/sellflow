import { privateApi, readJson } from "@/lib/auth/api";
import { createStore } from "@/services/management";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return createStore(actor, params.companyId, body);
  });
}
