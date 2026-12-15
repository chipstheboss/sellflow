import { BackLink } from "@/components/ui/page-links";
import Link from "next/link";
import { CarrierPrep } from "@/components/carrier-prep";
import { PrivateFrame } from "@/components/private-frame";
import { privatePage, rolePath } from "@/lib/auth/access";
import { orderList } from "@/services/order-access";

export const dynamic = "force-dynamic";

export default async function Page(
  props: {
    params: Promise<{ companyId: string }>; searchParams: Promise<{ page?: string | string[] }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;

  const {
    companyId
  } = params;

  const home = rolePath(companyId, "MERCHANT");
  const path = `${home}/livraisons`;
  const listing = await privatePage(path, (actor) => orderList(actor, companyId, ["MERCHANT"], {
    ready: "1", page: typeof searchParams.page === "string" ? searchParams.page : undefined,
  }));
  return <PrivateFrame title="Prêtes à expédier">
    <nav className="management-actions" aria-label="Livraisons"><BackLink href={`${home}/commandes`}>Retour aux commandes</BackLink></nav>
    {listing.orders.length ? <CarrierPrep key={listing.page} api={`/api/companies/${encodeURIComponent(companyId)}`}
      ordersPath={`${home}/commandes`} rows={listing.orders.map((order) => ({
        id: order.id, reference: order.reference, customer: order.customer.name, city: order.shippingCity,
        store: order.store.name, amount: order.codAmount.toFixed(2),
      }))} /> : <p>Aucune commande prête à expédier.</p>}
    {listing.pages > 1 && <nav className="management-actions" aria-label="Pagination des expéditions">
      {listing.page > 1 && <Link href={`${path}?page=${listing.page - 1}`}>Page précédente</Link>}
      <span>Page {listing.page} sur {listing.pages}</span>
      {listing.page < listing.pages && <Link href={`${path}?page=${listing.page + 1}`}>Page suivante</Link>}
    </nav>}
  </PrivateFrame>;
}
