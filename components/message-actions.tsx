"use client";

import { useConfirmation } from "./ui/confirmation";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitJson } from "@/lib/client/json";

export function MarkRead({ api, id }: { api: string; id?: string }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState("");
  return <div>
    <button className="secondary-button" disabled={saving || refreshing} onClick={async () => {
      setSaving(true);
      setError("");
      try {
        await submitJson(api, id ? { id } : { all: true }, "PATCH");
        startTransition(() => router.refresh());
      } catch (error) {
        setError(error instanceof Error ? error.message : "Impossible de marquer la notification.");
      } finally { setSaving(false); }
    }}>{id ? "Marquer comme lue" : "Tout marquer comme lu"}</button>
    {error && <p className="management-error" role="alert">{error}</p>}
  </div>;
}

export function ResendMessage({ api, uncertain }: { api: string; uncertain: boolean }) {
  const confirm = useConfirmation();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState("");
  return <div className="grid gap-2">
    <button className="secondary-button" disabled={saving || refreshing} onClick={async () => {
      const warning = uncertain ? "Le fournisseur a peut-être déjà transmis ce message."
        : "Le client a peut-être reçu une copie sur un autre canal.";
      if (!await confirm(warning + " Un renvoi peut créer un doublon. Confirmez-vous le renvoi ?")) return;
      setSaving(true);
      setError("");
      try {
        await submitJson(api, { acknowledgeDuplicate: true });
        startTransition(() => router.refresh());
      } catch (error) {
        setError(error instanceof Error ? error.message : "Le renvoi n’a pas été enregistré.");
      } finally { setSaving(false); }
    }}>Renvoyer le message</button>
    {uncertain && <p className="text-sm text-warning">Risque de doublon</p>}
    {error && <p className="management-error" role="alert">{error}</p>}
  </div>;
}
