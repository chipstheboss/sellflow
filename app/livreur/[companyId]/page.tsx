import { ExternalLink, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { DriverRefresh } from "@/components/driver-refresh";
import { DriverLocationSharing } from "@/components/driver-location-sharing";
import { DriverStatusForm } from "@/components/driver-status-form";
import { PrivateFrame } from "@/components/private-frame";
import { StatusBadge } from "@/components/ui/status-badge";
import { privatePage, rolePath } from "@/lib/auth/access";
import { deliveryLabels } from "@/lib/orders/rules";
import { driverDeliveryTargets, finalDelivery } from "@/lib/orders/shipping";
import { driverDeliveries } from "@/services/driver-deliveries";

export const dynamic = "force-dynamic";

export default async function DriverPage({ params }: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await params;
  const deliveries = await privatePage(rolePath(companyId, "DRIVER"), (actor) => driverDeliveries(actor, companyId));
  const api = `/api/companies/${encodeURIComponent(companyId)}/orders`;

  return <PrivateFrame title="Mes livraisons">
    <Link className="secondary-button" href="/mes-commandes" target="_blank" rel="noopener"
      aria-label="Mes commandes personnelles (nouvel onglet)">
      <ShoppingBag size={18} aria-hidden="true" />
      Mes commandes personnelles
      <ExternalLink size={15} aria-hidden="true" />
    </Link>
    <DriverRefresh />
    {deliveries.length === 0 && <p>Aucun colis ne vous a été affecté.</p>}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {deliveries.map(({ id, orderId, trackingNumber, order }) => {
        const status = order.deliveryStatus;
        const targets = driverDeliveryTargets(status);
        return <article className="management-section" key={id}>
          <div className="management-actions management-between">
            <h2 className="break-all">{order.reference}</h2>
            <StatusBadge status={status}>{deliveryLabels[status]}</StatusBadge>
          </div>
          <p>Suivi {trackingNumber}</p>
          {!finalDelivery(status) && <>
            <p>{order.customer.name} · <a href={`tel:${order.customer.phone}`}>{order.customer.phone}</a></p>
            <p>{order.shippingAddress}, {order.shippingCity}</p>
            <p><strong>{order.codAmount.toFixed(2)} MAD</strong> à encaisser</p>
          </>}
          {status === "IN_TRANSIT" && <DriverLocationSharing api={`${api}/${encodeURIComponent(orderId)}/shipment/location`} />}
          {targets.length > 0 && <DriverStatusForm key={status} api={`${api}/${encodeURIComponent(orderId)}/shipment/driver`}
            currentStatus={status} targets={targets} />}
        </article>;
      })}
    </div>
  </PrivateFrame>;
}
