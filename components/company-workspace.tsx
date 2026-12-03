import type { MembershipRole } from "@prisma/client";
import Link from "next/link";
import { InvitationForm } from "./account-forms";
import { PrivateFrame } from "./private-frame";
import { privatePage, rolePath } from "@/lib/auth/access";
import { orderList } from "@/services/order-access";
import { notifications } from "@/services/automation-settings";

export async function CompanyWorkspace({ companyId, role }: { companyId: string; role: MembershipRole }) {
  const { listing, alerts } = await privatePage(rolePath(companyId, role), async (actor) => {
    const listing = await orderList(actor, companyId, [role]);
    return { listing, alerts: role === "MERCHANT" ? await notifications(actor, companyId) : [] };
  });
  const { company, orders } = listing;
  return <PrivateFrame title={company.name}>
    <nav className="management-actions" aria-label="Espace de travail">
      <Link href="/espaces">Changer d’espace</Link>
      <Link href={`${rolePath(companyId, role)}/commandes`}>Voir les commandes</Link>
      {role === "MERCHANT" && <Link href={`${rolePath(companyId, role)}/livraisons`}>Prêtes à expédier</Link>}
      {role === "MERCHANT" && <Link href={`${rolePath(companyId, role)}/finances`}>Finances</Link>}
      {role === "MERCHANT" && <Link href={`${rolePath(companyId, role)}/pilotage`}>Tableau de bord</Link>}
      {role === "MERCHANT" && <Link href={`${rolePath(companyId, role)}/gestion`}>Gérer l’entreprise</Link>}
    </nav>
    {role === "MERCHANT" && alerts.length > 0 && <section className="workspace-section">
      <h2>Notifications</h2>
      <ul className="space-list">{alerts.map((notification) => <li key={notification.id}>
        <span>{notification.type === "ORDER_CONFIRMED" ? "Commande confirmée" : notification.type === "ORDER_CANCELLED" ? "Commande annulée"
          : notification.type === "ORDER_NO_ANSWER" ? "Commande sans réponse" : "Échec d’envoi"}</span>
        <Link href={`${rolePath(companyId, role)}/commandes/${notification.order.id}`}>{notification.order.reference}</Link>
      </li>)}</ul>
    </section>}
    <section className="workspace-section">
      <h2>{role === "AGENT" ? "Mes commandes affectées" : "Commandes"}</h2>
      {orders.length === 0 ? <p>Aucune commande à afficher.</p> : <ul className="space-list">
        {orders.map((order) => <li key={order.id}><Link href={`${rolePath(companyId, role)}/commandes/${order.id}`}>{order.reference}</Link><span>{order.shippingCity}</span></li>)}
      </ul>}
    </section>
    {role === "MERCHANT" && <section className="workspace-section">
      <h2>Inviter un membre</h2><InvitationForm companyId={companyId} />
    </section>}
  </PrivateFrame>;
}
