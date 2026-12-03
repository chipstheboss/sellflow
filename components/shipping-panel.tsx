"use client";

import { useConfirmation } from "./ui/confirmation";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { submitJson } from "@/lib/client/json";
import { deliveryLabels, type Delivery } from "@/lib/orders/rules";
import { deliveryTargets, finalDelivery } from "@/lib/orders/shipping";
import type { shipmentPanel } from "@/services/shipping";

type Panel = Awaited<ReturnType<typeof shipmentPanel>>;

export function ShippingPanel({ panel, api, management }: { panel: Panel; api: string; management: string }) {
  const confirm = useConfirmation();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean }>();

  async function save(event: FormEvent<HTMLFormElement>, method: "POST" | "PATCH", correction = false) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (correction && !await confirm("Appliquer cette correction au statut final et l’inscrire dans l’historique ?")) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      await submitJson(api, method === "POST" ? fields : { ...fields, expectedStatus: panel.status, correction }, method);
      setFeedback({ message: method === "POST" ? "Expédition enregistrée." : "Statut de livraison mis à jour.", error: false });
      router.refresh();
    } catch (error) {
      setFeedback({ message: error instanceof Error ? error.message : "Impossible d’enregistrer la livraison.", error: true });
    } finally { setBusy(false); }
  }

  function statusForm(targets: Delivery[], correction = false) {
    return <form className="account-form management-form" onSubmit={(event) => save(event, "PATCH", correction)}>
      <label>{correction ? "Statut corrigé" : "Nouveau statut"} <select name="status" defaultValue="" required>
        <option value="" disabled>Sélectionner un statut</option>
        {targets.map((status) => <option key={status} value={status}>{deliveryLabels[status]}</option>)}
      </select></label>
      {correction && <label>Motif de la correction <textarea name="reason" required maxLength={500} /></label>}
      <button className={correction ? "secondary-button" : "primary-button"} disabled={busy}>
        {correction ? "Appliquer la correction" : "Mettre à jour le statut"}
      </button>
    </form>;
  }

  const targets = deliveryTargets(panel.status);
  return <section className="management-section" id="expedition" aria-label="Expédition et livraison">
    <h2>Expédition et livraison</h2>
    {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "management-error" : "management-success"}>{feedback.message}</p>}
    {panel.shipment ? <>
      <p>{panel.shipment.carrier} · Suivi {panel.shipment.number}</p>
      <p>Expédiée le <time dateTime={panel.shipment.date}>{panel.shipment.date.split("-").reverse().join("/")}</time></p>
      {panel.shipment.link && <p><a href={panel.shipment.link.url} target="_blank" rel="noopener noreferrer">
        {panel.shipment.link.tracking ? "Suivre le colis" : "Ouvrir le site du transporteur"}
      </a></p>}
      {targets.length > 0 && statusForm(targets)}
      {finalDelivery(panel.status) && (panel.collected ? <p>La collecte COD enregistrée verrouille le statut de livraison.</p>
        : <details className="management-box"><summary>Corriger exceptionnellement le statut final</summary>
          {statusForm(deliveryTargets(panel.status, true), true)}
        </details>)}
    </> : panel.ready ? (panel.carriers.length ? <form className="account-form management-form" onSubmit={(event) => save(event, "POST")}>
      <label>Transporteur <select name="carrierId" defaultValue="" required>
        <option value="" disabled>Sélectionner un transporteur</option>
        {panel.carriers.map((carrier) => <option key={carrier.id} value={carrier.id}>{carrier.name}</option>)}
      </select></label>
      <label>Numéro de suivi <input name="trackingNumber" required maxLength={100} /></label>
      <label>Date d’expédition <input name="shippedOn" type="date" defaultValue={panel.today} max={panel.today} required /></label>
      <button className="primary-button" disabled={busy}>Enregistrer l’expédition</button>
    </form> : <p><Link href={management}>Configurer un transporteur actif pour cette boutique</Link></p>)
      : <p>Une commande confirmée avec des coordonnées valides et au moins un article peut être expédiée.</p>}
  </section>;
}
