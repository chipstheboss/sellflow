import { AcceptInvitation } from "@/components/account-forms";
import { PrivateFrame } from "@/components/private-frame";
import { getActor } from "@/lib/auth/access";

export const dynamic = "force-dynamic";
export default async function Invitation() {
  const actor = await getActor();
  return <PrivateFrame title="Rejoindre une équipe" showLogout={Boolean(actor)}>
    <AcceptInvitation email={actor?.email ?? null} />
  </PrivateFrame>;
}
