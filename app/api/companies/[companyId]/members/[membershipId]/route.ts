import { privateApi, readJson } from "@/lib/auth/api";
import { manageMember } from "@/services/management";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  props: { params: Promise<{ companyId: string; membershipId: string }> }
) {
  const params = await props.params;
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return manageMember(actor, params.companyId, params.membershipId, body);
  });
}
