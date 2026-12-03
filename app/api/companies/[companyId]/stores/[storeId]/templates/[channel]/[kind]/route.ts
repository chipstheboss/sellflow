import { privateApi, readJson } from "@/lib/auth/api";
import { saveTemplate } from "@/services/management";

export const dynamic = "force-dynamic";

export async function PUT(
  request: Request,
  props: { params: Promise<{ companyId: string; storeId: string; channel: string; kind: string }> }
) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return saveTemplate(actor, params.companyId, params.storeId, params.channel, params.kind, body);
  });
}
