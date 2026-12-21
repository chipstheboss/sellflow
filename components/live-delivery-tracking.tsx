"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { confirmationLabels, deliveryLabels, type Delivery } from "@/lib/orders/rules";
import { lastKnownLifetime, type LiveLocation } from "@/lib/orders/location";
import type { customerTracking } from "@/services/customer-tracking";
import { DeliveryMap } from "./delivery-map";

const localTime = new Intl.DateTimeFormat("fr-MA", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Casablanca" });
type CustomerTracking = Awaited<ReturnType<typeof customerTracking>>;

function useDeliveryRefresh<T extends { location: LiveLocation | null }>(api: string, initial: T | null) {
  const [data, setData] = useState<T | null>(initial);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    async function refresh() {
      if (document.hidden || busy) return;
      busy = true;
      let denied = false;
      const timeout = AbortSignal.timeout(10000);
      try {
        const response = await fetch(api, { cache: "no-store", signal: AbortSignal.any([controller.signal, timeout]) });
        denied = [401, 403, 404].includes(response.status);
        if (!response.ok) throw new Error("Suivi indisponible");
        const latest = await response.json() as T;
        if (controller.signal.aborted) return;
        setData(latest);
        setUnavailable(false);
      } catch {
        if (!controller.signal.aborted) {
          setData(previous => {
            if (denied || !previous) return null;
            const point = previous.location;
            return { ...previous, location: point && Date.now() - Date.parse(point.observedAt) < lastKnownLifetime
              ? { ...point, stale: true } : null };
          });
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

export function MerchantDeliveryTracking({ api, status }: { api: string; status: Delivery }) {
  const router = useRouter();
  const { data, unavailable } = useDeliveryRefresh<{ status: Delivery; location: LiveLocation | null }>(api, null);
  useEffect(() => {
    if (data && data.status !== status) router.refresh();
  }, [data, status, router]);
  return <div className="management-box grid gap-2">
    <h3 className="font-bold">Position du livreur</h3>
    {unavailable && data && <p role="status">Connexion interrompue · données non actualisées.</p>}
    {data?.status === "IN_TRANSIT" ? <DeliveryMap location={data.location} />
      : <p>{unavailable ? "Position temporairement indisponible." : "Aucun partage en cours."}</p>}
  </div>;
}

export function CustomerDeliveryTracking({ api, initial }: { api: string; initial: CustomerTracking }) {
  const { data, unavailable } = useDeliveryRefresh(api, initial);
  if (!data) return <p role="status">{unavailable ? "Suivi temporairement indisponible." : "Chargement du suivi…"}</p>;
  return <>
    <section aria-labelledby="delivery-progress" className="storefront-card">
      <h2 id="delivery-progress" className="text-xl font-bold">Suivi de la livraison</h2>
      {unavailable && <p role="status">Connexion interrompue · données non actualisées.</p>}
      <p><strong>{deliveryLabels[data.status]}</strong> · {confirmationLabels[data.confirmationStatus]}</p>
      {data.trackingNumber && <p>Numéro de suivi {data.trackingNumber}</p>}
      {data.status === "IN_TRANSIT" && <DeliveryMap location={data.location} approximate />}
    </section>
    <section aria-labelledby="tracking-steps" className="storefront-card">
      <h2 id="tracking-steps" className="text-xl font-bold">Étapes du colis</h2>
      <ol className="parcel-timeline">
        <li>Commande enregistrée · <time dateTime={data.createdAt}>{localTime.format(new Date(data.createdAt))}</time></li>
        {data.events.map(({ id, at, status }) => status && <li key={id}>
          {deliveryLabels[status]} · <time dateTime={at}>{localTime.format(new Date(at))}</time>
        </li>)}
      </ol>
    </section>
  </>;
}
