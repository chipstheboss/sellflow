import type { MembershipRole } from "@prisma/client";
import Link from "next/link";
import { InvitationForm } from "./account-forms";
import { PrivateFrame } from "./private-frame";
import { privatePage, rolePath } from "@/lib/auth/access";
import { orderList } from "@/services/order-access";
import { notifications } from "@/services/automation-settings";
import { unreadNotifications } from "@/services/notifications";
import { notificationLabels } from "@/lib/messages";

export async function CompanyWorkspace({ companyId, role }: { companyId: string; role: MembershipRole }) {
  const { listing, alerts, unread } = await privatePage(rolePath(companyId, role), async (actor) => {
    const listing = await orderList(actor, companyId, [role]);
    const [alerts, unread] = role === "MERCHANT"
      ? await Promise.all([notifications(actor, companyId), unreadNotifications(actor, companyId)]) : [[], 0] as const;
    return { listing, alerts, unread };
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
      {role === "MERCHANT" && <>
        <Link href={`${rolePath(companyId, role)}/notifications`}>Notifications ({unread} non {unread === 1 ? "lue" : "lues"})</Link>
        <Link href={`${rolePath(companyId, role)}/messages`}>Journal des messages</Link>
      </>}
    </nav>
    {role === "MERCHANT" && alerts.length > 0 && <section className="workspace-section">
      <h2>Notifications</h2>
      <ul className="space-list">{alerts.map((notification) => <li key={notification.id}>
        <span>{notificationLabels[notification.type]}</span>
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
