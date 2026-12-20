"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { submitJson } from "@/lib/client/json";
import type { automationSettings } from "@/services/automation-settings";

type Data = Awaited<ReturnType<typeof automationSettings>>;
const states: Record<string, string> = {
  PENDING: "Planifiée", PUBLISHED: "Publiée", RUNNING: "En cours", COMPLETED: "Terminée", FAILED: "En échec", CANCELLED: "Annulée",
};
const errors: Record<string, string> = {
  NO_ACTIVE_AGENT: "Aucun agent actif et disponible", RETRYABLE_TRANSPORT: "Échec temporaire du transport",
  EXECUTION_ERROR: "Erreur technique", ATTEMPTS_EXHAUSTED: "Tentatives épuisées", DELIVERY_UNCERTAIN: "Résultat d’envoi incertain",
  NO_CHANNEL_DELIVERED: "Aucun canal n’a confirmé l’envoi", CHANNEL_DISABLED: "Canal désactivé",
  RULE_DISABLED: "Règle désactivée", ORDER_CHANGED: "Statut de commande modifié", INCOMPLETE_ORDER: "Commande incomplète",
};
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" });

export function AutomationPanel({ api, ordersPage, initial, whatsapp, simulation }: { api: string; ordersPage: string; initial: Data; simulation?: boolean; whatsapp?: boolean }) {
  const [settings, setSettings] = useState(initial.rules);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ success: boolean; text: string }>();
  const router = useRouter();
  const update = (key: string, data: Partial<Data["rules"][number]>) =>
    setSettings((list) => list.map((row) => row.key === key ? { ...row, ...data } : row));

  return <section className="management-section" aria-labelledby="automation-heading">
    <h2 id="automation-heading">Automatisations de la boutique</h2>
    <p>Les délais de relance et d’affectation commencent à l’envoi de la demande de confirmation.</p>
    <form className="account-form management-form" onSubmit={async (event) => {
      event.preventDefault();
      setBusy(true);
      setFeedback(undefined);
      try {
        await submitJson(api, Object.fromEntries(settings.map(({ key, active, delayMinutes, channel }) =>
          [key, { active, delayMinutes, channel }])), "PUT");
        setFeedback({ success: true, text: "Règles enregistrées." });
        router.refresh();
      } catch (error) {
        setFeedback({ success: false, text: error instanceof Error ? error.message : "Enregistrement impossible." });
      } finally {
        setBusy(false);
      }
    }}>
      {settings.map((row) => <fieldset className="management-box" key={row.key}>
        <legend>{row.name}</legend>
        <div className="management-grid">
          <label className="management-check"><input type="checkbox" checked={row.active}
            onChange={(event) => update(row.key, { active: event.target.checked })} /> Active</label>
          <label>Délai en minutes <input type="number" min={0} max={43200} required value={row.delayMinutes}
            onChange={(event) => update(row.key, { delayMinutes: Number(event.target.value) })} /></label>
          {row.message && <label>Canal <select value={row.channel ?? ""} onChange={(event) => {
            const value = event.target.value;
            update(row.key, { channel: value === "SMS" || value === "EMAIL" || value === "WHATSAPP" ? value : null });
          }}><option value="">Canal disponible</option><option value="EMAIL">E-mail</option>{simulation && <option value="SMS">SMS simulé</option>}
            {(whatsapp || row.channel === "WHATSAPP") && <option value="WHATSAPP">WhatsApp</option>}</select></label>}
        </div>
      </fieldset>)}
      <div className="management-actions">
        <button className="primary-button" disabled={busy}>Enregistrer les règles</button>
        <button type="button" className="secondary-button" onClick={() => {
          update("reminder", { delayMinutes: 0 });
          update("assignment", { delayMinutes: 1 });
        }}>Préparer des délais de démonstration</button>
      </div>
      {feedback && <p role={feedback.success ? "status" : "alert"} className={feedback.success ? "management-success" : "management-error"}>{feedback.text}</p>}
    </form>
    <div className="management-actions management-between"><h3>Exécutions récentes</h3>
      <button className="secondary-button" onClick={() => router.refresh()}>Actualiser les exécutions</button>
    </div>
    {!initial.jobs.length ? <p>Aucune tâche pour cette boutique.</p> : <ul className="space-list">
      {initial.jobs.map((job) => <li key={job.id}>
        <div><strong>{job.execution?.rule.name ?? "Envoi de confirmation"}</strong>
          <p>{states[job.status]} · {job.attempts} tentative(s) · {date.format(new Date(job.runAt))}</p>
          {(job.lastErrorCode ?? job.execution?.errorCode) && <p>{errors[job.lastErrorCode ?? job.execution!.errorCode!] ?? (job.lastErrorCode ?? job.execution?.errorCode)}</p>}
        </div>
        {job.order && <Link href={`${ordersPage}/${job.order.id}`}>{job.order.reference}</Link>}
      </li>)}
    </ul>}
  </section>;
}
