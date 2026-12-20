import { Truck } from "lucide-react";
import { membershipsFor, rolePath, type Actor } from "@/lib/auth/access";
import Link from "next/link";
import { LogoutButton } from "@/components/auth-controls";
import { Brand } from "@/components/ui/brand";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export async function StorefrontHeader({ path, actor }: { path: string; actor: Actor | null }) {
  const drivers = actor && !actor.isPlatformAdmin
    ? (await membershipsFor(actor)).filter(m => m.role === "DRIVER" && m.active && m.status === "ACTIVE")
    : [];
  return <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:gap-3 sm:px-8 sm:py-5">
    <Brand />
    <nav aria-label="Navigation des boutiques" className="flex flex-wrap items-center gap-2 sm:gap-3">
      <Link className="hidden text-sm font-semibold text-ink sm:inline" href="/boutiques">Toutes les boutiques</Link>
      {actor && <>
        <span className="status-badge storefront-client-badge">Espace client</span>
        <Link className="storefront-orders-link text-sm font-semibold text-ink" href="/mes-commandes">Mes commandes</Link>
        <div className="hidden flex-wrap gap-3 sm:flex">
        {drivers.map(({ companyId, name }) => (
          <Link key={companyId} className="secondary-button" href={rolePath(companyId, "DRIVER")}>
            <Truck size={17} aria-hidden="true" />
            {drivers.length === 1 ? "Mes livraisons" : "Mes livraisons · " + name}
          </Link>
        ))}
        </div>
      </>}
      <div className="hidden items-center gap-3 sm:flex">
        <ThemeToggle />
        {actor ? <LogoutButton /> : <Link className="secondary-button" href={`/connexion?next=${encodeURIComponent(path)}`}>Se connecter</Link>}
      </div>
      {!actor && <Link className="secondary-button storefront-mobile-signin" href={`/connexion?next=${encodeURIComponent(path)}`}>Connexion</Link>}
      <details className="storefront-menu sm:hidden">
        <summary className="secondary-button">Menu</summary>
        <div className="storefront-menu-panel">
          <Link className="secondary-button" href="/boutiques">Toutes les boutiques</Link>
        {drivers.map(({ companyId, name }) => (
          <Link key={companyId} className="secondary-button" href={rolePath(companyId, "DRIVER")}>
            <Truck size={17} aria-hidden="true" />
            {drivers.length === 1 ? "Mes livraisons" : "Mes livraisons · " + name}
          </Link>
        ))}
          <ThemeToggle />
          {actor && <LogoutButton />}
        </div>
      </details>
    </nav>
  </header>;
}
