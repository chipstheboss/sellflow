import type { MembershipRole } from "@prisma/client";
import { ArrowRight, Bell, ChevronRight, ClipboardList, Plus, Truck } from "lucide-react";
import Link from "next/link";
import { PrivateFrame } from "./private-frame";
import { OrderReference } from "./ui/page-links";
import { StatusBadge } from "./ui/status-badge";
import { privatePage, rolePath } from "@/lib/auth/access";
import { notificationLabels } from "@/lib/messages";
import { confirmationLabels, deliveryLabels } from "@/lib/orders/rules";
import { notifications } from "@/services/automation-settings";
import { unreadNotifications } from "@/services/notifications";
import { orderList } from "@/services/order-access";

export async function CompanyWorkspace({ companyId, role }: { companyId: string; role: MembershipRole }) {
  const home = rolePath(companyId, role);
  const merchant = role === "MERCHANT";
  const { listing, alerts, unread } = await privatePage(home, async (actor) => {
    const listing = await orderList(actor, companyId, [role]);
    const [alerts, unread] = merchant
      ? await Promise.all([notifications(actor, companyId), unreadNotifications(actor, companyId)]) : [[], 0] as const;
    return { listing, alerts, unread };
  });

  return <PrivateFrame title={listing.company.name}>
    {merchant && <div className="management-actions">
      <Link className="primary-button" href={home + "/commandes/nouvelle"}>
        <Plus size={18} aria-hidden="true" /> Nouvelle commande
      </Link>
      <Link className="secondary-button" href={home + "/livraisons"}>
        <Truck size={18} aria-hidden="true" /> Prêtes à expédier
      </Link>
    </div>}
    <div className="workspace-overview" data-merchant={merchant}>
      <section className="management-section workspace-panel" aria-labelledby="workspace-orders-heading">
        <div className="workspace-panel-heading">
          <ClipboardList size={19} aria-hidden="true" />
          <h2 id="workspace-orders-heading">{merchant ? "Commandes récentes" : "Mes commandes affectées"}</h2>
        </div>
        {listing.orders.length ? <ul className="workspace-rows">
          {listing.orders.slice(0, 5).map((order) => {
            const status = order.deliveryStatus === "NOT_SHIPPED" ? order.confirmationStatus : order.deliveryStatus;
            const label = order.deliveryStatus === "NOT_SHIPPED"
              ? confirmationLabels[order.confirmationStatus] : deliveryLabels[order.deliveryStatus];
            return <li key={order.id}>
              <Link className="workspace-row" href={home + "/commandes/" + order.id}>
                <div className="workspace-row-content">
                  <OrderReference reference={order.reference} />
                  {order.shippingCity && <span className="workspace-row-meta">{order.shippingCity}</span>}
                </div>
                <StatusBadge status={status}>{label}</StatusBadge>
                <ChevronRight className="workspace-row-chevron" size={16} aria-hidden="true" />
              </Link>
            </li>;
          })}
        </ul> : <p className="workspace-row-meta">Aucune commande à afficher.</p>}
        <Link className="quiet-button workspace-panel-link" href={home + "/commandes"}>
          Voir toutes les commandes <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
      {merchant && <section className="management-section workspace-panel" aria-labelledby="workspace-alerts-heading">
        <div className="workspace-panel-heading">
          <Bell size={19} aria-hidden="true" />
          <h2 id="workspace-alerts-heading">Notifications</h2>
          {unread > 0 && <span className="status-badge" data-tone="info">{unread} non {unread === 1 ? "lue" : "lues"}</span>}
        </div>
        {alerts.length ? <ul className="workspace-rows">
          {alerts.slice(0, 4).map((notification) => <li key={notification.id}>
            <Link className="workspace-row" href={home + "/commandes/" + notification.order.id}>
              <div className="workspace-row-content">
                <span className="workspace-notification">{notificationLabels[notification.type]}</span>
                <span className="workspace-row-meta"><OrderReference reference={notification.order.reference} /></span>
              </div>
              <ChevronRight className="workspace-row-chevron" size={16} aria-hidden="true" />
            </Link>
          </li>)}
        </ul> : <p className="workspace-row-meta">Aucune notification.</p>}
        <Link className="quiet-button workspace-panel-link" href={home + "/notifications"}>
          Voir toutes les notifications <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>}
    </div>
  </PrivateFrame>;
}
