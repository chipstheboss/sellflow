import { BackLink } from "@/components/ui/page-links";
import { OrderForm } from "@/components/order-forms";
import { PrivateFrame } from "@/components/private-frame";
import { privatePage, rolePath } from "@/lib/auth/access";
import { orderCreationStores } from "@/services/order-access";

export const dynamic = "force-dynamic";
export default async function NewOrder(props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  const { companyId } = params;
  const path = `${rolePath(companyId, "MERCHANT")}/commandes`;
  const stores = await privatePage(`${path}/nouvelle`, (actor) => orderCreationStores(actor, companyId));
  return <PrivateFrame title="Nouvelle commande">
    <BackLink href={path}>Retour aux commandes</BackLink>
    {stores.length === 0 && <p>Créez ou réactivez une boutique avant de saisir une commande.</p>}
    <section className="management-section">
      <OrderForm api={`/api/companies/${encodeURIComponent(companyId)}/orders`} page={path} stores={stores} />
    </section>
  </PrivateFrame>;
}
