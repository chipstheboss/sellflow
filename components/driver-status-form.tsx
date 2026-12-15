"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { submitJson } from "@/lib/client/json";
import { deliveryLabels, type Delivery } from "@/lib/orders/rules";

export function DriverStatusForm({ api, currentStatus, targets }: { api: string; currentStatus: Delivery; targets: Delivery[] }) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await submitJson(api, { status, reason: body.get("reason"), expectedStatus: currentStatus }, "PATCH");
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Impossible de mettre à jour la livraison.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="account-form management-form" onSubmit={submit}>
    <label>Nouveau statut <select value={status} onChange={(event) => setStatus(event.target.value)} required>
      <option value="">Choisir un statut</option>
      {targets.map((value) => <option key={value} value={value}>{deliveryLabels[value]}</option>)}
    </select></label>
    {status === "FAILED" && <label>Motif de l’échec <textarea name="reason" required maxLength={500} rows={2} /></label>}
    <button className="primary-button" disabled={busy}>Enregistrer le statut</button>
    {error && <p role="alert" className="management-error">{error}</p>}
  </form>;
}
