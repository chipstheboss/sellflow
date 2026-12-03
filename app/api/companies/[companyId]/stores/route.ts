import { privateApi, readJson } from "@/lib/auth/api";
import { createStore } from "@/services/management";

export const dynamic = "force-dynamic";

export async function POST(request: Request, props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return createStore(actor, params.companyId, body);
  });
}
