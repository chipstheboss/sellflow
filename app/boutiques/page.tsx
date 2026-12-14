import Link from "next/link";
import { ArrowRight, MapPin, Store } from "lucide-react";
import { StorefrontHeader } from "@/components/storefront-header";
import { getActor } from "@/lib/auth/access";
import { listStorefronts } from "@/services/storefront";

export const dynamic = "force-dynamic";

export default async function Shops({ searchParams }: { searchParams: Promise<{ apres?: string }> }) {
  const { apres } = await searchParams;
  const [stores, actor] = await Promise.all([listStorefronts(apres), getActor()]);
  const shown = stores.slice(0, 24);
  const next = stores.length > shown.length ? shown.at(-1)?.id : undefined;
  return <>
    <a className="skip-link" href="#contenu">Aller au contenu</a>
    <StorefrontHeader path="/boutiques" signedIn={Boolean(actor)} />
    <main id="contenu" tabIndex={-1} className="mx-auto grid max-w-6xl gap-7 px-4 pb-12 pt-4 sm:px-8">
      <div className="storefront-banner">
        <div className="grid gap-3">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Les boutiques SellFlow</h1>
          <p>Découvrez les produits des vendeurs et payez à la livraison.</p>
        </div>
        <Store size={40} aria-hidden="true" />
      </div>
      {shown.length === 0 ? <p className="storefront-card text-muted">Aucune boutique à afficher.</p> : <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((shop) => <li className="storefront-card" key={shop.id}>
          <h2 className="break-words text-xl font-bold">{shop.name}</h2>
          <p className="flex gap-2 text-muted"><MapPin size={18} aria-hidden="true" />{shop.city}</p>
          <Link className="secondary-button storefront-link" href={`/boutiques/${encodeURIComponent(shop.id)}`} aria-label={`Voir la boutique ${shop.name}`}>
            Voir la boutique <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </li>)}
      </ul>}
      {(next || apres) && <nav className="management-actions" aria-label="Pages de boutiques">
        {apres && <Link className="secondary-button" href="/boutiques">Première page</Link>}
        {next && <Link className="secondary-button" href={`/boutiques?apres=${encodeURIComponent(next)}`}>Page suivante</Link>}
      </nav>}
    </main>
  </>;
}
