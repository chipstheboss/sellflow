import { redirect } from "next/navigation";
import { landingPath, privatePage } from "@/lib/auth/access";

export const dynamic = "force-dynamic";
export default async function AccountHome() {
  redirect(await privatePage("/accueil", landingPath));
}
