import { privateApi } from "@/lib/auth/api";
import { revokeInvitation } from "@/services/management";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  props: { params: Promise<{ companyId: string; invitationId: string }> }
) {
  const params = await props.params;
  return privateApi(request, (actor) => revokeInvitation(actor, params.companyId, params.invitationId));
}
