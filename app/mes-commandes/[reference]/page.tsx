import { BackLink } from "@/components/ui/page-links";
import { CustomerDeliveryTracking } from "@/components/live-delivery-tracking";
import { StorefrontHeader } from "@/components/storefront-header";
import { privatePage } from "@/lib/auth/access";
import { customerTracking } from "@/services/customer-tracking";

export const dynamic = "force-dynamic";

export default async function MyOrder({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const path = `/mes-commandes/${encodeURIComponent(reference)}`;
  const { actor, order } = await privatePage(path, async actor => ({ actor, order: await customerTracking(actor, reference) }));
  return <>
    <StorefrontHeader path={path} actor={actor} />
    <main className="mx-auto grid max-w-4xl gap-5 px-4 py-6 sm:px-8">
      <BackLink href="/mes-commandes">Retour à mes commandes</BackLink>
      <h1 className="text-3xl font-bold">{order.store}</h1>
      <p className="break-all">{order.reference}</p>
      <CustomerDeliveryTracking api={`/api${path}`} initial={order} />
    </main>
  </>;
}
