"use client";

import { useConfirmation } from "./ui/confirmation";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { submitJson } from "@/lib/client/json";
import { deliveryLabels, type Delivery } from "@/lib/orders/rules";
import { deliveryTargets, finalDelivery } from "@/lib/orders/shipping";
import type { shipmentPanel } from "@/services/shipping";
import { MerchantDeliveryTracking } from "./live-delivery-tracking";

type Panel = Awaited<ReturnType<typeof shipmentPanel>>;

export function ShippingPanel({ panel, api, management }: { panel: Panel; api: string; management: string }) {
  const confirm = useConfirmation();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean }>();

  const integrated = panel.integration;
  const waiting = ["PENDING", "PUBLISHED", "RUNNING"];
  const queued = waiting.includes(integrated?.status ?? "");
  const tracking = waiting.includes(integrated?.trackingJob?.status ?? "");

  useEffect(() => {
    if (!queued && !tracking) return;
    const timer = setInterval(() => router.refresh(), 1800);
    return () => clearInterval(timer);
  }, [queued, tracking, router]);

  async function applyIntegration(method: "POST" | "PATCH", fields: object) {
    setBusy(true);
    setFeedback(undefined);
    try {
      await submitJson(api, { ...fields, integrated: true }, method);
      setFeedback({ message: "Demande transporteur mise en file.", error: false });
      router.refresh();
    } catch (error) {
      setFeedback({ message: error instanceof Error ? error.message : "Transporteur indisponible.", error: true });
    } finally { setBusy(false); }
  }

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

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const driverMembershipId = new FormData(event.currentTarget).get("driver");
    setBusy(true);
    setFeedback(undefined);
    try {
      await submitJson(`${api}/driver`, { driverMembershipId: driverMembershipId || null }, "PUT");
      setFeedback({ message: driverMembershipId ? "Livreur affecté." : "Affectation retirée.", error: false });
      router.refresh();
    } catch (error) {
      setFeedback({ message: error instanceof Error ? error.message : "Impossible d’affecter le colis.", error: true });
    } finally { setBusy(false); }
  }

  const targets = deliveryTargets(panel.status);
  const assignedDriver = panel.drivers?.find(({ id }) => id === panel.driverMembershipId);
  return <section className="management-section" id="expedition" aria-label="Expédition et livraison">
    <h2>Expédition et livraison</h2>
    {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "management-error" : "management-success"}>{feedback.message}</p>}
    {panel.shipment ? <>
      <p>{panel.shipment.carrier} · Suivi {panel.shipment.number}</p>
      <p>Expédiée le <time dateTime={panel.shipment.date}>{panel.shipment.date.split("-").reverse().join("/")}</time></p>
      {panel.shipment.link && <p><a href={panel.shipment.link.url} target="_blank" rel="noopener noreferrer">
        {panel.shipment.link.tracking ? "Suivre le colis" : "Ouvrir le site du transporteur"}
      </a></p>}
      {panel.drivers && <div className="management-box">
        <p>Livreur affecté · {assignedDriver?.name ?? assignedDriver?.email ?? (panel.driverMembershipId ? "Livreur indisponible" : "Aucun")}</p>
        {!finalDelivery(panel.status) && (panel.drivers.length > 0 || panel.driverMembershipId ? (
          <form className="account-form management-form" key={panel.driverMembershipId ?? "unassigned"} onSubmit={assign}>
            <label>Livreur <select name="driver" defaultValue={assignedDriver?.id ?? ""}>
              <option value="">Aucun livreur</option>
              {panel.drivers.map(({ id, name, email }) => <option key={id} value={id}>{name ?? email ?? id}</option>)}
            </select></label>
            <button className="secondary-button" disabled={busy}>Enregistrer l’affectation du livreur</button>
          </form>
        ) : <p>Invitez un livreur dans <Link href={`${management.split("/boutiques/")[0]}/gestion`}>Gérer l’entreprise</Link>.</p>)}
      </div>}
      {panel.drivers && panel.driverMembershipId && !finalDelivery(panel.status) && <MerchantDeliveryTracking key={api} status={panel.status} api={`${api}/location`} />}
      {targets.length > 0 && statusForm(targets)}
      {finalDelivery(panel.status) && (panel.collected ? <p>La collecte COD enregistrée verrouille le statut de livraison.</p>
        : <details className="management-box"><summary>Corriger exceptionnellement le statut final</summary>
          {statusForm(deliveryTargets(panel.status, true), true)}
        </details>)}
      {tracking && <p role="status">Suivi transporteur en cours…</p>}
      {integrated?.trackingJob?.status === "FAILED" && <p role="status">Suivi indisponible. Réessayer la synchronisation.</p>}
      {integrated?.trackingJob?.lastErrorCode === "CARRIER_EVENT_OBSOLETE" && <p role="status">Événement de suivi ignoré. Le statut actuel est conservé.</p>}
      {integrated?.canTrack && (integrated.mode === "simulated" ?
        <form className="account-form management-form" onSubmit={(event) => {
          event.preventDefault();
          void applyIntegration("PATCH", Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          <label>Événement de suivi simulé <select name="status" required defaultValue="">
            <option value="" disabled>Sélectionner un événement</option>
            {(["IN_TRANSIT", "DELIVERED", "FAILED", "RETURNED"] as const).map((status) => <option key={status} value={status}>{deliveryLabels[status]}</option>)}
          </select></label>
          <button className="secondary-button" disabled={busy}>Simuler le suivi</button>
          <button type="button" className="secondary-button" onClick={() => router.refresh()}>Actualiser le suivi</button>
        </form> : <button className="secondary-button" disabled={busy} onClick={() => applyIntegration("PATCH", {})}>Synchroniser le suivi</button>)}
    </> : panel.ready ? (panel.carriers.length && !panel.manualLocked ? <form className="account-form management-form" onSubmit={(event) => save(event, "POST")}>
      <label>Transporteur <select name="carrierId" defaultValue="" required>
        <option value="" disabled>Sélectionner un transporteur</option>
        {panel.carriers.map((carrier) => <option key={carrier.id} value={carrier.id}>{carrier.name}</option>)}
      </select></label>
      <label>Numéro de suivi <input name="trackingNumber" required maxLength={100} /></label>
      <label>Date d’expédition <input name="shippedOn" type="date" defaultValue={panel.today} max={panel.today} required /></label>
      <button className="primary-button" disabled={busy}>Enregistrer l’expédition</button>
    </form> : !panel.carriers.length && <p><Link href={management}>Configurer un transporteur actif pour cette boutique</Link></p>)
      : <p>Une commande confirmée avec des coordonnées valides et au moins un article peut être expédiée.</p>}
    {!panel.shipment && panel.manualLocked && !integrated && <p>Réactiver le transporteur intégré pour rapprocher la demande en cours.</p>}
    {!panel.shipment && panel.ready && integrated && panel.carriers.length > 0 && <>
      <h3>{integrated.mode === "simulated" ? "Transporteur simulé" : "Transporteur intégré"}</h3>
      {queued && <p role="status">Création du colis en cours…</p>}
      {(integrated.status === "FAILED" || integrated.status === "CANCELLED") && <p>{integrated.error === "PROVIDER_REJECTED" ? "Création refusée par le fournisseur." : "Création non confirmée. Relancer le rapprochement."}</p>}
      {(integrated.mode === "simulated" || panel.carriers.some((carrier) => carrier.id === integrated.carrierId)) &&
        <form className="account-form management-form" onSubmit={(event) => {
          event.preventDefault();
          void applyIntegration("POST", Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          {integrated.mode === "simulated" && <label>Transporteur de simulation <select name="carrierId" required>
            {panel.carriers.map((carrier) => <option key={carrier.id} value={carrier.id}>{carrier.name}</option>)}
          </select></label>}
          <button className="secondary-button" disabled={busy || queued}>
            {integrated.status === "FAILED" || integrated.status === "CANCELLED" ? "Rapprocher la demande" : integrated.mode === "simulated" ? "Créer un colis simulé" : "Créer via le transporteur"}
          </button>
        </form>}
    </>}
  </section>;
}
