"use client";

import type { StorefrontApproval } from "@prisma/client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { submitJson } from "@/lib/client/json";

export function StorefrontReview({ companyId, approval, active }: {
  companyId: string; approval: StorefrontApproval; active: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const labels = { APPROVED: "Vitrine autorisée", PENDING: "Validation en attente", REJECTED: "Publication refusée" };

  async function review(decision: "APPROVED" | "REJECTED") {
    setBusy(true);
    setMessage("");
    try {
      await submitJson(`/api/admin/companies/${encodeURIComponent(companyId)}/storefront`, { decision }, "PATCH");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Décision impossible.");
    } finally { setBusy(false); }
  }

  return <div className="grid gap-2">
    <span>{labels[approval]}</span>
    {active && approval !== "APPROVED" && <div className="management-actions">
      <button type="button" className="secondary-button" disabled={busy} onClick={() => void review("APPROVED")}>Autoriser la vitrine</button>
      {approval === "PENDING" && <button type="button" className="secondary-button" disabled={busy} onClick={() => void review("REJECTED")}>Refuser la publication</button>}
    </div>}
    {message && <p role="alert">{message}</p>}
  </div>;
}
