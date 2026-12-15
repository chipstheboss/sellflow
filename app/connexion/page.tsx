import Link from "next/link";
import { redirect } from "next/navigation";
import { EmailSignIn } from "@/components/email-account-forms";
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
  const contextual = searchParams.next !== undefined;
  const actor = await getActor();
  if (actor && contextual) redirect(callbackUrl);
  const configured = googleConfigured();
  const registration = contextual ? `/inscription?next=${encodeURIComponent(callbackUrl)}` : "/inscription";

  return (
    <main className="auth-layout">
      <section className="auth-panel">
        <div className="management-actions management-between"><Brand /><ThemeToggle /></div>
        <div className="auth-main">
          <h1>Bienvenue sur SellFlow</h1>
          <p>{contextual ? "Connectez-vous pour continuer." : "Choisissez comment accéder à SellFlow."}</p>
          {searchParams.error && <p className="auth-message" role="alert">Connexion Google refusée. Vérifiez le compte utilisé ou reprenez votre méthode de connexion habituelle.</p>}
          {contextual ? <GoogleButton enabled={configured} callbackUrl={callbackUrl} />
            : actor ? <>
              <Link className="primary-button" href="/boutiques">Continuer comme client</Link>
              <Link className="secondary-button" href="/accueil">Ouvrir l’espace vendeur</Link>
            </> : <>
              <GoogleButton enabled={configured} callbackUrl="/boutiques" label="Se connecter comme client" />
              <GoogleButton enabled={configured} callbackUrl="/accueil" label="Se connecter comme vendeur" />
            </>}
          {!actor && <>
            <EmailSignIn next={callbackUrl} />
            <Link className="auth-hint" href={registration}>Créer un compte par e-mail</Link>
          </>}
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
