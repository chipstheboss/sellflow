"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { submitJson } from "@/lib/client/json";
import type { integrationOverview } from "@/services/integrations";

type Data = Awaited<ReturnType<typeof integrationOverview>>;
const states: Record<string, string> = {
  PENDING: "En attente", PUBLISHED: "En attente", RUNNING: "En cours",
  COMPLETED: "Importée", FAILED: "En échec", CANCELLED: "Ignorée",
};
const reasons: Record<string, string> = {
  SHOPIFY_ORDER_OUT_OF_SCOPE: "Commande annulée, déjà payée ou hors périmètre COD MAD.",
  SHOPIFY_ORDER_INVALID: "Coordonnées, articles ou montant invalides.",
  SHOPIFY_ORDER_ALREADY_IMPORTED: "Cette commande existe déjà.",
  SHOPIFY_QUERY_REJECTED: "Shopify a refusé la requête GraphQL.",
  PROVIDER_REJECTED: "Shopify a refusé la connexion.",
  PROVIDER_UNAVAILABLE: "Shopify est temporairement indisponible.",
  STORE_INACTIVE: "La boutique est inactive.",
};
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" });

export function IntegrationPanel({ api, data }: { api: string; data: Data }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>();
  const pending = data.shopifyJobs.some((job) => ["PENDING", "PUBLISHED", "RUNNING"].includes(job.status));

  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(timer);
  }, [pending, router]);

  async function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const externalId = new FormData(event.currentTarget).get("externalId");
    setSaving(true);
    setFeedback(undefined);
    try {
      const result = await submitJson<{ queued: boolean }>(api, { externalId });
      setFeedback({ error: false, text: result.queued ? "Commande Shopify fictive mise en file." : "Cet événement a déjà été reçu." });
      router.refresh();
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : "Simulation indisponible." });
    } finally { setSaving(false); }
  }

  if (!data.shopify && !data.whatsapp && !data.carrier) return null;
  return <section className="management-section" aria-labelledby="integration-heading">
    <h2 id="integration-heading">Intégrations</h2>
    <p>{data.mode === "simulated" ? "Mode simulé · données fictives" : "Mode connecté"}</p>
    {data.whatsapp && <p>WhatsApp est disponible dans les canaux de confirmation de la boutique.</p>}
    {data.carrier && <p>Le transporteur intégré est disponible dans la fiche d’une commande prête à expédier.</p>}
    {data.shopify && <>
      <div className="management-actions management-between">
        <h3>Import Shopify</h3>
        <button className="secondary-button" onClick={() => router.refresh()}>Actualiser les imports</button>
      </div>
      {data.mode === "simulated" && data.active && <form className="account-form management-form" onSubmit={simulate}>
        <label>Identifiant de commande fictive <input name="externalId" inputMode="numeric" pattern="[0-9]{1,24}" defaultValue="249001" required /></label>
        <button className="primary-button" disabled={saving}>Simuler un événement Shopify</button>
      </form>}
      {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
      {data.shopifyJobs.length ? <ul className="space-list">
        {data.shopifyJobs.map((job) => <li key={job.id}>
          <div><strong>{states[job.status]}</strong> · {date.format(new Date(job.createdAt))}
            {job.lastErrorCode && <p>{reasons[job.lastErrorCode] ?? "Traitement à vérifier."}</p>}
          </div>
        </li>)}
      </ul> : <p>Aucun événement Shopify reçu.</p>}
    </>}
  </section>;
}
