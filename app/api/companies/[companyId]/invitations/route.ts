import { privateApi, readJson } from "@/lib/auth/api";
import { inviteMember } from "@/services/accounts";

export const dynamic = "force-dynamic";

export function POST(request: Request, { params }: { params: { companyId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return inviteMember(actor, params.companyId, body.email, body.role);
  });
}
