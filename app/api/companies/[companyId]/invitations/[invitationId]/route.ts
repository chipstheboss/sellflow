import { privateApi } from "@/lib/auth/api";
import { revokeInvitation } from "@/services/management";

export const dynamic = "force-dynamic";

export function DELETE(request: Request, { params }: { params: { companyId: string; invitationId: string } }) {
  return privateApi(request, (actor) => revokeInvitation(actor, params.companyId, params.invitationId));
}
