import Link from "next/link";
import { redirect } from "next/navigation";
import { GoogleButton } from "@/components/auth-controls";
import { getActor } from "@/lib/auth/access";
import { googleConfigured } from "@/lib/auth/options";
import { safeNextPath } from "@/lib/auth/paths";
import { Brand } from "@/components/ui/brand";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export const dynamic = "force-dynamic";

export default async function SignIn(props: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const searchParams = await props.searchParams;
  const callbackUrl = safeNextPath(typeof searchParams.next === "string" ? searchParams.next : undefined);
  if (await getActor()) redirect(callbackUrl);
  const configured = googleConfigured();

  return (
    <main className="auth-layout">
      <section className="auth-panel">
        <div className="management-actions management-between"><Brand /><ThemeToggle /></div>
        <div className="auth-main">
          <h1>Bienvenue sur SellFlow</h1>
          <p>Connectez-vous pour accéder à votre espace de travail.</p>
          {searchParams.error && <p className="auth-message" role="alert">Connexion refusée. Vérifiez votre compte Google et réessayez.</p>}
          <GoogleButton enabled={configured} callbackUrl={callbackUrl} />
          {!configured && <p className="auth-message" role="status">Google OAuth reste à configurer pour cet environnement.</p>}
          <p className="auth-hint">Vous rejoignez une équipe ? Ouvrez l’invitation reçue par e-mail.</p>
        </div>
        <Link className="auth-hint" href="/">Retour à l’accueil</Link>
      </section>
      <aside className="auth-aside" aria-label="À propos de SellFlow">
        <div>
          <h2>Gérez vos commandes en paiement à la livraison.</h2>
          <p>Suivez la confirmation, la livraison et les reversements depuis votre espace SellFlow.</p>
        </div>
      </aside>
    </main>
  );
}
