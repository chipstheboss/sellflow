import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { StorefrontHeader } from "@/components/storefront-header";
import { StorefrontLogo } from "@/components/storefront-logo";
import { StorefrontOrder } from "@/components/storefront-order";
import { getActor } from "@/lib/auth/access";
import { storefront } from "@/services/storefront";

export const dynamic = "force-dynamic";

export default async function Shop({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const [shop, actor] = await Promise.all([storefront(storeId), getActor()]);
  if (!shop) notFound();
  const path = `/boutiques/${encodeURIComponent(shop.id)}`;
  const client = actor?.email && actor.emailVerified && !actor.isPlatformAdmin ? { name: actor.name, email: actor.email } : null;
  return <>
    <a className="skip-link" href="#contenu">Aller au contenu</a>
    <StorefrontHeader path={path} signedIn={Boolean(actor)} />
    <main id="contenu" tabIndex={-1} className="mx-auto grid max-w-6xl gap-7 px-4 pb-12 pt-4 sm:px-8">
      <div className="storefront-banner">
        <div className="grid min-w-0 gap-3">
          <p className="flex items-center gap-2 text-sm"><MapPin size={18} aria-hidden="true" />{shop.city}</p>
          <h1 className="break-words text-3xl font-bold tracking-tight sm:text-5xl">{shop.name}</h1>
          <p>Paiement à la livraison</p>
        </div>
        <StorefrontLogo key={shop.logoSrc} src={shop.logoSrc} name={shop.name} />
      </div>
      {shop.products.length === 0 ? <p className="storefront-card text-muted">Cette boutique n’a aucun produit disponible pour le moment.</p>
        : <StorefrontOrder products={shop.products} path={path} client={client} signedIn={Boolean(actor)} />}
      <Link className="w-fit font-semibold text-accent" href="/boutiques">Retour aux boutiques</Link>
    </main>
  </>;
}
