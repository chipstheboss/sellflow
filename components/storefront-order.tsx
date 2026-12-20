"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, type FormEvent } from "react";
import { ShoppingBag } from "lucide-react";
import { submitJson } from "@/lib/client/json";
import type { CatalogueProduct } from "@/services/storefront";

const wholeNumber = new Intl.NumberFormat("fr-MA");
function mad(cents: bigint) {
  return `${wholeNumber.format(cents / 100n)},${(cents % 100n).toString().padStart(2, "0")} MAD`;
}

function ProductPhoto({ src, name }: { src: string; name: string }) {
  const [unavailable, setUnavailable] = useState(false);
  if (unavailable) return null;
  return <div className="storefront-product-image">
    <Image src={src} alt={name} fill sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 350px"
      className="object-cover" unoptimized referrerPolicy="no-referrer" onError={() => setUnavailable(true)} />
  </div>;
}

export function StorefrontOrder({ products, path, client, signedIn }: {
  products: CatalogueProduct[]; path: string; client: { email: string; name: string | null } | null; signedIn: boolean;
}) {
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [checkoutId, setCheckoutId] = useState<string>();
  const [reference, setReference] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const items = products.flatMap((product) => {
    const quantity = Number(quantities[product.id] || 0);
    return Number.isInteger(quantity) && quantity > 0 && quantity <= 99 ? [{
      productId: product.id, quantity, price: product.price, name: product.name,
    }] : [];
  });
  const total = items.reduce((sum, item) => sum + BigInt(item.price.replace(".", "")) * BigInt(item.quantity), 0n);

  async function order(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !items.length) return;
    setError("");
    const key = checkoutId ?? crypto.randomUUID();
    setCheckoutId(key);
    setBusy(true);
    const data = new FormData(event.currentTarget);
    try {
      const result = await submitJson<{ reference: string }>(`/api${path}/commandes`, {
        checkoutId: key, items: items.map(({ productId, quantity, price }) => ({ productId, quantity, price })),
        name: data.get("name"), phone: data.get("phone"), address: data.get("address"), city: data.get("city"),
      });
      setReference(result.reference);
    } catch (err) {
      setError(err instanceof Error ? err.message : "La commande n’a pas pu être enregistrée.");
    } finally {
      setBusy(false);
    }
  }

  if (reference) return <section className="storefront-card w-full max-w-xl" aria-live="polite">
    <h2 className="text-2xl font-bold">Commande enregistrée</h2>
    <p className="break-words">Référence <strong>{reference}</strong></p>
    <p>SellFlow envoie la demande de confirmation à <strong className="break-words">{client?.email}</strong>. Ouvrez le lien reçu pour confirmer votre commande.</p>
    <Link className="primary-button storefront-link" href={`/mes-commandes/${encodeURIComponent(reference)}`}>Suivre ma commande</Link>
    <button className="secondary-button storefront-link" type="button" onClick={() => {
      setReference(undefined);
      setCheckoutId(undefined);
      setQuantities({});
    }}>Nouvelle commande</button>
  </section>;

  return <form onSubmit={order} className={items.length ? "storefront-layout storefront-layout-with-cart" : "storefront-layout"}>
    {client && items.length > 0 && <div className="storefront-mobile-cart">
      <a className="primary-button" href="#checkout-title">
        <ShoppingBag size={18} aria-hidden="true" />
        <span>Panier</span>
        <strong aria-live="polite">{mad(total)}</strong>
      </a>
    </div>}
    <section className="grid min-w-0 gap-4" aria-labelledby="products-title">
      <h2 id="products-title" className="text-2xl font-bold">Produits</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {products.map((product) => {
          const src = product.hasPhoto ? `/api${path}/produits/${encodeURIComponent(product.id)}/photo` : product.imageUrl;
          return <li key={product.id} className="storefront-card storefront-product">
            {src && <ProductPhoto key={src} src={src} name={product.name} />}
            <div className="storefront-product-details">
              <h3 className="break-words text-lg font-bold">{product.name}</h3>
              {product.description && <p className="whitespace-pre-line break-words text-muted">{product.description}</p>}
              <p className="font-semibold text-accent">{mad(BigInt(product.price.replace(".", "")))}</p>
              {client && <label className="storefront-field w-fit">
                Quantité <input aria-label={`Quantité pour ${product.name}`} type="number" min={0} max={99} step={1}
                  value={quantities[product.id] ?? "0"} disabled={busy} onChange={(event) => {
                    const value = event.currentTarget.value;
                    setQuantities((previous) => ({ ...previous, [product.id]: value }));
                  }} />
              </label>}
            </div>
          </li>;
        })}
      </ul>
    </section>
    <section className="storefront-card storefront-checkout" aria-labelledby="checkout-title">
      <h2 id="checkout-title" tabIndex={-1} className="flex items-center gap-2 text-xl font-bold"><ShoppingBag size={20} aria-hidden="true" /> Votre commande</h2>
      {!client ? signedIn ? <p>Connectez-vous avec un compte client vérifié pour commander.</p> : <>
        <p className="text-muted">Connectez-vous à votre compte pour choisir vos produits et passer commande.</p>
        <Link className="primary-button" href={`/connexion?next=${encodeURIComponent(path)}`}>Se connecter comme client</Link>
      </> : <>
        {items.length ? <ul className="grid gap-2">{items.map((item) => <li key={item.productId} className="flex justify-between gap-3 border-b border-edge pb-2 text-sm">
          <span className="min-w-0 break-words">{item.name} × {item.quantity}</span>
          <span className="shrink-0">{mad(BigInt(item.price.replace(".", "")) * BigInt(item.quantity))}</span>
        </li>)}</ul> : <p className="text-sm text-muted">Choisissez la quantité des produits à commander.</p>}
        <p className="flex flex-wrap justify-between gap-2 font-semibold" aria-live="polite">
          <span>Total à la livraison</span><strong>{mad(total)}</strong>
        </p>
        <div className="grid min-w-0 gap-3 border-t border-edge pt-4">
          <label className="storefront-field">Nom complet <input name="name" autoComplete="name" minLength={2} maxLength={120} defaultValue={client.name ?? ""} required /></label>
          <label className="storefront-field">E-mail vérifié <input type="email" autoComplete="email" value={client.email} readOnly /></label>
          <label className="storefront-field">Téléphone <input name="phone" type="tel" autoComplete="tel" minLength={8} maxLength={35} required /></label>
          <label className="storefront-field">Adresse de livraison <input name="address" autoComplete="street-address" minLength={3} maxLength={240} required /></label>
          <label className="storefront-field">Ville <input name="city" autoComplete="address-level2" minLength={2} maxLength={100} required /></label>
        </div>
        {error && <>
          <p className="management-error" role="alert">{error}</p>
          <Link href="/mes-commandes">Vérifier mes commandes</Link>
        </>}
        <button type="submit" className="primary-button" disabled={!items.length || busy}>{busy ? "Enregistrement…" : "Passer la commande"}</button>
      </>}
    </section>
  </form>;
}
