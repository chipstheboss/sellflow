"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { submitJson } from "@/lib/client/json";
import { externalMessageStatus } from "@/lib/messages";

type Entry = { id: string; kind: "CONFIRMATION" | "REMINDER" | "THANK_YOU"; channel: "SMS" | "EMAIL" | "WHATSAPP"; providerStatus: string | null; previewAvailable: boolean; status: "QUEUED" | "SENT" | "FAILED" | "UNCERTAIN"; recipientMasked: string; errorCode: string | null; createdAt: string };
type Journal = { job: { status: string } | null; messages: Entry[] };
const statuses = { QUEUED: "En attente", SENT: "Envoyé", FAILED: "Échec", UNCERTAIN: "Résultat incertain" };
const errors: Record<string, string> = {
  RECIPIENT_UNAVAILABLE: "Destinataire absent ou invalide",
  SEND_IN_PROGRESS: "Envoi commencé, résultat non confirmé",
  PROVIDER_REJECTED: "Envoi refusé par le fournisseur",
  DELIVERY_UNCERTAIN: "Résultat du fournisseur inconnu",
  RETRYABLE_TRANSPORT: "Échec temporaire, nouvelle tentative planifiée",
};
const dates = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });

export function ConfirmationJournal({ api, sendable }: { api: string; sendable: boolean }) {
  const router = useRouter();
  const [journal, setJournal] = useState<Journal>();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sms, setSms] = useState<{ id: string; text: string; sender: string }>();
  const pending = journal?.job && ["PENDING", "PUBLISHED", "RUNNING"].includes(journal.job.status);

  useEffect(() => {
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      try {
        const response = await fetch(api, { cache: "no-store" });
        if (!response.ok) throw new Error("Le journal est indisponible.");
        const value = await response.json() as Journal;
        if (gone) return;
        setJournal(value);
        if (value.job && ["PENDING", "PUBLISHED", "RUNNING"].includes(value.job.status)) timer = setTimeout(refresh, 1000);
        else if (pending) router.refresh();
      } catch {
        if (!gone) setError("Le journal est indisponible.");
      }
    }
    void refresh();
    return () => { gone = true; clearTimeout(timer); };
  }, [api, pending, router]);

  async function send() {
    setSending(true);
    setError("");
    try {
      const job = await submitJson<{ status: string }>(api, {});
      setJournal((current) => ({ job, messages: current?.messages ?? [] }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Demande non enregistrée.");
    } finally { setSending(false); }
  }

  async function openSms(id: string) {
    if (sms?.id === id) { setSms(undefined); return; }
    setError("");
    try {
      const response = await fetch(`${api}/sms/${encodeURIComponent(id)}`, { cache: "no-store" });
      const preview = await response.json() as { text?: string; sender?: string; error?: string };
      if (!response.ok || !preview.text || !preview.sender) throw new Error(preview.error ?? "Aperçu indisponible.");
      setSms({ id, text: preview.text, sender: preview.sender });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Aperçu indisponible.");
    }
  }

  return <>
    {sendable && journal && !journal.job && <button className="primary-button" disabled={sending} onClick={send}>Envoyer le lien de confirmation</button>}
    {pending && <p role="status">Envoi en cours…</p>}
    {journal?.job?.status === "FAILED" && <p className="management-error">Aucun canal n’a confirmé l’envoi.</p>}
    {error && <p className="management-error" role="alert">{error}</p>}
    {journal?.messages.length === 0 && !pending && <p>Aucun message de confirmation enregistré.</p>}
    {!!journal?.messages.length && <ul className="space-list">{journal.messages.map((message) => <li key={message.id}>
      <div>
        <strong>{message.channel === "SMS" ? "SMS simulé" : message.channel === "WHATSAPP" ? "WhatsApp" : "E-mail"} · {externalMessageStatus(message.providerStatus) ?? statuses[message.status]}</strong>
        <p>{message.kind === "REMINDER" ? "Relance · " : message.kind === "THANK_YOU" ? "Remerciement · " : ""}{message.recipientMasked} · {dates.format(new Date(message.createdAt))}</p>
        {message.errorCode && <p>{errors[message.errorCode] ?? "Envoi non confirmé"}</p>}
      </div>
      {message.previewAvailable && message.status === "SENT" && <button className="secondary-button" onClick={() => openSms(message.id)}>{sms?.id === message.id ? "Fermer l’aperçu" : message.channel === "WHATSAPP" ? "Voir le WhatsApp simulé" : "Voir le SMS simulé"}</button>}
      {sms?.id === message.id && <div className="simulation-preview"><strong>{sms.sender}</strong><p>{sms.text}</p></div>}
    </li>)}</ul>}
  </>;
}
