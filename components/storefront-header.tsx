import Link from "next/link";
import { LogoutButton } from "@/components/auth-controls";
import { Brand } from "@/components/ui/brand";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export function StorefrontHeader({ path, signedIn }: { path: string; signedIn: boolean }) {
  return <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-8">
    <Brand />
    <nav aria-label="Navigation des boutiques" className="flex flex-wrap items-center gap-3">
      <Link className="text-sm font-semibold text-ink" href="/boutiques">Toutes les boutiques</Link>
      {signedIn && <>
        <span className="status-badge">Espace client</span>
        <Link className="text-sm font-semibold text-ink" href="/mes-commandes">Mes commandes</Link>
      </>}
      <ThemeToggle />
      {signedIn ? <LogoutButton /> : <Link className="secondary-button" href={`/connexion?next=${encodeURIComponent(path)}`}>Se connecter</Link>}
    </nav>
  </header>;
}
