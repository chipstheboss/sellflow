import Link from "next/link";
import { OrderForm } from "@/components/order-forms";
import { PrivateFrame } from "@/components/private-frame";
import { privatePage, rolePath } from "@/lib/auth/access";
import { orderOptions } from "@/services/order-access";

export const dynamic = "force-dynamic";
export default async function NewOrder(props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  const { companyId } = params;
  const path = `${rolePath(companyId, "MERCHANT")}/commandes`;
  const options = await privatePage(`${path}/nouvelle`, (actor) => orderOptions(actor, companyId, ["MERCHANT"]));
  const stores = options.stores.filter((store) => store.active);
  return <PrivateFrame title="Nouvelle commande">
    <Link href={path}>Retour aux commandes</Link>
    {stores.length === 0 && <p>Créez ou réactivez une boutique avant de saisir une commande.</p>}
    <section className="management-section">
      <OrderForm api={`/api/companies/${encodeURIComponent(companyId)}/orders`} page={path} stores={stores} />
    </section>
  </PrivateFrame>;
}
