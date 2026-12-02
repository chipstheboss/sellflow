import { redirect } from "next/navigation";
import { CompanyForm } from "@/components/account-forms";
import { PrivateFrame } from "@/components/private-frame";
import { landingPath, privatePage } from "@/lib/auth/access";

export const dynamic = "force-dynamic";
export default async function Onboarding() {
  const path = await privatePage("/demarrage", landingPath);
  if (path !== "/demarrage") redirect(path);
  return (
    <PrivateFrame title="Créer votre espace commerçant">
      <p>Renseignez le nom de votre entreprise pour créer votre espace SellFlow.</p>
      <CompanyForm />
    </PrivateFrame>
  );
}
