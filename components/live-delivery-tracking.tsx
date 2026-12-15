"use client";

import { useEffect, useState } from "react";
import { confirmationLabels, deliveryLabels, type Delivery } from "@/lib/orders/rules";
import type { LiveLocation } from "@/lib/orders/location";
import type { customerTracking } from "@/services/customer-tracking";
import { DeliveryMap } from "./delivery-map";

const localTime = new Intl.DateTimeFormat("fr-MA", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Casablanca" });
type CustomerTracking = Awaited<ReturnType<typeof customerTracking>>;

function useDeliveryRefresh<T>(api: string, initial: T | null) {
  const [data, setData] = useState<T | null>(initial);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    async function refresh() {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const response = await fetch(api, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Suivi indisponible");
        const latest = await response.json() as T;
        if (controller.signal.aborted) return;
        setData(latest);
        setUnavailable(false);
      } catch {
        if (!controller.signal.aborted) {
          setData(null);
          setUnavailable(true);
        }
      } finally { busy = false; }
    }
    void refresh();
    const timer = window.setInterval(refresh, 5_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [api]);
  return { data, unavailable };
}

export function MerchantDeliveryTracking({ api }: { api: string }) {
  const { data, unavailable } = useDeliveryRefresh<{ status: Delivery; location: LiveLocation | null }>(api, null);
  return <div className="management-box grid gap-2">
    <h3 className="font-bold">Position du livreur</h3>
    {data?.location ? <DeliveryMap location={data.location} />
      : <p>{unavailable ? "Position temporairement indisponible." : "La position s’affiche lorsque le livreur la partage pendant le trajet."}</p>}
  </div>;
}

export function CustomerDeliveryTracking({ api, initial }: { api: string; initial: CustomerTracking }) {
  const { data, unavailable } = useDeliveryRefresh(api, initial);
  if (!data) return <p role="status">{unavailable ? "Suivi temporairement indisponible." : "Chargement du suivi…"}</p>;
  return <>
    <section aria-labelledby="delivery-progress" className="storefront-card">
      <h2 id="delivery-progress" className="text-xl font-bold">Suivi de la livraison</h2>
      <p><strong>{deliveryLabels[data.status]}</strong> · {confirmationLabels[data.confirmationStatus]}</p>
      {data.trackingNumber && <p>Numéro de suivi {data.trackingNumber}</p>}
      {data.location ? <DeliveryMap location={data.location} approximate />
        : data.status === "IN_TRANSIT" && <p>La position du colis s’affiche pendant le partage du trajet.</p>}
    </section>
    <section aria-labelledby="tracking-steps" className="storefront-card">
      <h2 id="tracking-steps" className="text-xl font-bold">Étapes du colis</h2>
      <ol className="grid gap-2">
        <li>Commande enregistrée · <time dateTime={data.createdAt}>{localTime.format(new Date(data.createdAt))}</time></li>
        {data.events.map(({ id, at, status }) => status && <li key={id}>
          {deliveryLabels[status]} · <time dateTime={at}>{localTime.format(new Date(at))}</time>
        </li>)}
      </ol>
    </section>
  </>;
}
