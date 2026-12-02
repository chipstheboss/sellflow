import { privateApi, readJson } from "@/lib/auth/api";
import { manageMember } from "@/services/management";

export const dynamic = "force-dynamic";

export function PATCH(request: Request, { params }: { params: { companyId: string; membershipId: string } }) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return manageMember(actor, params.companyId, params.membershipId, body);
  });
}
