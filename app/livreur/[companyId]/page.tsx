import { ExternalLink, ShoppingBag, MapPin, Phone, Wallet, Package, Truck } from "lucide-react";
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
  const { deliveries, scope } = await privatePage(rolePath(companyId, "DRIVER"), async (actor) => ({
    deliveries: await driverDeliveries(actor, companyId), scope: companyId + ":" + actor.id,
  }));
  const pending = deliveries.filter(d => d.order.deliveryStatus === "SHIPPED").map(d => d.id);
  const moving = deliveries.filter(d => d.order.deliveryStatus === "IN_TRANSIT").length;
  const api = `/api/companies/${encodeURIComponent(companyId)}/orders`;

  return <PrivateFrame title="Mes livraisons">
    <Link className="secondary-button" href="/mes-commandes" target="_blank" rel="noopener"
      aria-label="Mes commandes personnelles (nouvel onglet)">
      <ShoppingBag size={18} aria-hidden="true" />
      Mes commandes personnelles
      <ExternalLink size={15} aria-hidden="true" />
    </Link>
    <div className="driver-summary">
      <span><Package aria-hidden />{pending.length} à prendre en charge</span>
      <span><Truck aria-hidden />{moving} en trajet</span>
    </div>
    <DriverRefresh key={scope} scope={scope} pending={pending} />
    {deliveries.length === 0 && <p>Aucun colis ne vous a été affecté.</p>}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {deliveries.map(({ id, orderId, trackingNumber, order }) => {
        const status = order.deliveryStatus;
        const targets = driverDeliveryTargets(status);
        return <article id={"parcel-" + id} className="management-section driver-parcel" key={id}>
          <div className="management-actions management-between">
            <h2 className="break-all">{order.reference}</h2>
            <StatusBadge status={status}>{deliveryLabels[status]}</StatusBadge>
          </div>
          <p className="driver-info"><Package size={18} aria-hidden />Suivi {trackingNumber}</p>
          {!finalDelivery(status) && <>
            <p className="driver-info"><Phone size={18} aria-hidden />{order.customer.name} · <a href={`tel:${order.customer.phone}`}>{order.customer.phone}</a></p>
            <p className="driver-info"><MapPin size={18} aria-hidden /><span>{order.shippingAddress}, {order.shippingCity}</span></p>
            <p className="driver-info driver-total"><Wallet size={18} aria-hidden /><strong>{order.codAmount.toFixed(2)} MAD</strong> à encaisser</p>
          </>}
          {status === "IN_TRANSIT" && <DriverLocationSharing api={`${api}/${encodeURIComponent(orderId)}/shipment/location`} />}
          {targets.length > 0 && <DriverStatusForm key={status} api={`${api}/${encodeURIComponent(orderId)}/shipment/driver`}
            currentStatus={status} targets={targets} />}
        </article>;
      })}
    </div>
  </PrivateFrame>;
}
