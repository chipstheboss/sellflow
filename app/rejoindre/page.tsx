import { redirect } from "next/navigation";
import { PrivateFrame } from "@/components/private-frame";
import { landingPath, membershipsFor, privatePage } from "@/lib/auth/access";

export const dynamic = "force-dynamic";

export default async function JoinTeam() {
  const next = await privatePage("/rejoindre", async (actor) => {
    if (actor.isPlatformAdmin || (await membershipsFor(actor)).length) return landingPath(actor);
    return null;
  });
  if (next) redirect(next);
  return <PrivateFrame title="Rejoindre une équipe de livraison">
    <p>Demandez à votre vendeur de vous inviter comme livreur à l’adresse utilisée pour ce compte. Ouvrez ensuite le lien reçu par e-mail.</p>
  </PrivateFrame>;
}
