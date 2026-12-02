import { privateApi, readJson } from "@/lib/auth/api";
import { saveTemplate } from "@/services/management";

export const dynamic = "force-dynamic";

export function PUT(request: Request, { params }: { params: { companyId: string; storeId: string; channel: string; kind: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return saveTemplate(actor, params.companyId, params.storeId, params.channel, params.kind, body);
  });
}
