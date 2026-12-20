import Link from "next/link";
import { StorefrontHeader } from "@/components/storefront-header";
import { OrderReference } from "@/components/ui/page-links";
import { StatusBadge } from "@/components/ui/status-badge";
import { privatePage } from "@/lib/auth/access";
import { confirmationLabels, deliveryLabels } from "@/lib/orders/rules";
import { customerOrders } from "@/services/customer-tracking";

export const dynamic = "force-dynamic";

export default async function MyOrders() {
  const { actor, orders } = await privatePage("/mes-commandes", async actor => ({ actor, orders: await customerOrders(actor) }));
  const date = new Intl.DateTimeFormat("fr-MA", { dateStyle: "medium", timeZone: "Africa/Casablanca" });
  return <>
    <StorefrontHeader path="/mes-commandes" actor={actor} />
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-6 sm:px-8">
      <h1 className="text-3xl font-bold">Mes commandes</h1>
      {orders.length === 0 ? <p>Aucune commande passée depuis une vitrine avec ce compte.</p> : <ul className="grid gap-3 sm:grid-cols-2">
        {orders.map((order) => <li className="storefront-card" key={order.reference}>
          <h2 className="text-xl font-bold">{order.store}</h2>
          <p className="text-sm text-muted"><OrderReference reference={order.reference} /> · {date.format(order.createdAt)}</p>
          <div className="management-actions">
            <StatusBadge status={order.confirmationStatus}>{confirmationLabels[order.confirmationStatus]}</StatusBadge>
            <StatusBadge status={order.deliveryStatus}>{deliveryLabels[order.deliveryStatus]}</StatusBadge>
          </div>
          <Link className="secondary-button storefront-link" href={`/mes-commandes/${encodeURIComponent(order.reference)}`}>Suivre la commande</Link>
        </li>)}
      </ul>}
    </main>
  </>;
}
