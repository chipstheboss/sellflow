"use client";

import { useConfirmation } from "./ui/confirmation";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { submitJson } from "@/lib/client/json";

export function FinanceForm({ endpoint, collection, initialAmount, today, minDate }: {
  endpoint: string; collection: boolean; initialAmount: string; today: string; minDate?: string;
}) {
  const router = useRouter();
  const confirm = useConfirmation();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const prompt = collection ? "Enregistrer définitivement cet encaissement ?" : "Enregistrer définitivement ce reversement ?";
    if (!await confirm(prompt)) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await submitJson(endpoint, data);
      form.reset();
      setSuccess(collection ? "Encaissement enregistré." : "Reversement enregistré.");
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Impossible d’enregistrer l’opération.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <form className="account-form management-form" onSubmit={save}>
    <label>Montant (MAD) <input key={initialAmount} inputMode="decimal" name="amount" defaultValue={initialAmount} required maxLength={15} /></label>
    {!collection && <label>Référence du reversement <input name="reference" required maxLength={120} /></label>}
    <label>{collection ? "Date d’encaissement" : "Date du reversement"}
      <input type="date" name={collection ? "collectedOn" : "paidOn"} defaultValue={today} min={minDate} max={today} required />
    </label>
    <button className="primary-button" disabled={busy}>{collection ? "Enregistrer l’encaissement" : "Enregistrer le reversement"}</button>
    {error && <p className="management-error" role="alert">{error}</p>}
    {success && <p className="management-success" role="status">{success}</p>}
  </form>;
}
