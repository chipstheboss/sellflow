import Link from "next/link";
import { redirect } from "next/navigation";
import { EmailRegistrationForm } from "@/components/email-account-forms";
import { Brand } from "@/components/ui/brand";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { getActor, landingPath } from "@/lib/auth/access";
import { googleConfigured } from "@/lib/auth/options";
import { safeNextPath } from "@/lib/auth/paths";

export const dynamic = "force-dynamic";

export default async function RegistrationPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const query = await searchParams;
  const next = safeNextPath(typeof query.next === "string" ? query.next : undefined);
  const actor = await getActor();
  if (actor) redirect(query.next ? next : await landingPath(actor));
  const login = query.next ? `/connexion?next=${encodeURIComponent(next)}` : "/connexion";

  return <main className="auth-layout">
    <section className="auth-panel">
      <div className="management-actions management-between"><Brand /><ThemeToggle /></div>
      <div className="auth-main">
        <h1>Créer un compte SellFlow</h1>
        <EmailRegistrationForm next={next} contextual={typeof query.next === "string"} google={googleConfigured()} />
        <Link className="auth-hint" href={login}>J’ai déjà un compte</Link>
      </div>
    </section>
    <aside className="auth-aside">
      <div>
        <h2>Votre accès à SellFlow</h2>
        <p>Le client commande après vérification de son e-mail. Le vendeur prépare sa vitrine, puis l’administrateur autorise sa publication. Le livreur rejoint une équipe par invitation.</p>
      </div>
    </aside>
  </main>;
}
