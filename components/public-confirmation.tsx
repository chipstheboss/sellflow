"use client";

import { useEffect, useRef, useState } from "react";
import { submitJson } from "@/lib/client/json";

type Decision = "CONFIRMED" | "CANCELLED";
type Summary = {
  reference: string; shippingCity: string; codAmount: string; items: { label: string; quantity: number }[];
};
type Result =
  | { kind: "summary"; order: Summary }
  | { kind: "review"; decision: Decision; proof: string }
  | { kind: "result"; decision: Decision | "NO_ANSWER" }
  | { kind: "unavailable" };

const titles = { CONFIRMED: "Commande confirmée", CANCELLED: "Commande annulée", NO_ANSWER: "Demande clôturée" };

export function PublicConfirmation() {
  const token = useRef("");
  const inFlight = useRef(false);
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let version = 0;
    function loadLink() {
      const requestVersion = ++version;
      const candidate = window.location.hash.slice(1);
      token.current = candidate;
      setResult(undefined);
      setError("");
      if (!/^[A-Za-z0-9_-]{43}$/.test(candidate)) {
        setError("Ce lien est invalide ou a expiré.");
        return;
      }
      submitJson<Result>("/api/public/confirmation", { token: candidate, action: "preview" })
        .then((data) => { if (version === requestVersion) setResult(data); })
        .catch((cause: unknown) => {
          if (version === requestVersion) setError(cause instanceof Error ? cause.message : "Ce lien n’est plus disponible.");
        });
    }
    loadLink();
    window.addEventListener("hashchange", loadLink);
    return () => {
      version++;
      window.removeEventListener("hashchange", loadLink);
    };
  }, []);

  async function action(next: "preview" | "choose" | "commit", decision?: Decision, proof?: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    const activeToken = token.current;
    setBusy(true);
    setError("");
    try {
      const data = await submitJson<Result>("/api/public/confirmation", { action: next, token: activeToken, decision, proof });
      if (token.current === activeToken) setResult(data);
    } catch (cause) {
      if (token.current === activeToken) setError(cause instanceof Error ? cause.message : "Une erreur est survenue.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <section className="confirmation-card" aria-live="polite">
    {!result && <><h1>Confirmation de commande</h1>{!error && <p>Chargement du lien…</p>}</>}
    {result?.kind === "unavailable" && <h1>Lien indisponible</h1>}
    {result?.kind === "summary" && <>
      <h1>Vérifiez votre commande</h1>
      <dl className="confirmation-summary">
        <div><dt>Référence</dt><dd>{result.order.reference}</dd></div>
        <div><dt>Ville de livraison</dt><dd>{result.order.shippingCity}</dd></div>
        <div><dt>À payer à la livraison</dt><dd>{result.order.codAmount} MAD</dd></div>
      </dl>
      <h2>Articles</h2>
      <ul className="confirmation-items">{result.order.items.map((item, index) => <li key={index}><span>{item.label}</span><span>× {item.quantity}</span></li>)}</ul>
      <div className="confirmation-actions">
        <button className="primary-button" disabled={busy} onClick={() => action("choose", "CONFIRMED")}>Confirmer</button>
        <button className="secondary-button" disabled={busy} onClick={() => action("choose", "CANCELLED")}>Annuler</button>
      </div>
    </>}
    {result?.kind === "review" && <>
      <h1>{result.decision === "CONFIRMED" ? "Valider la confirmation" : "Valider l’annulation"}</h1>
      <p>Votre décision sera définitive après validation.</p>
      <div className="confirmation-actions">
        <button className="primary-button" disabled={busy} onClick={() => action("commit", result.decision, result.proof)}>Valider ma décision</button>
        <button className="secondary-button" disabled={busy} onClick={() => action("preview")}>Revenir à la commande</button>
      </div>
    </>}
    {result?.kind === "result" && <h1>{titles[result.decision]}</h1>}
    {error && <p className="management-error" role="alert">{error}</p>}
  </section>;
}
