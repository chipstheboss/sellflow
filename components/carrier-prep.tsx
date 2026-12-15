"use client";

import { ClipboardCopy, Download, Truck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { OrderReference } from "./ui/page-links";

const formatAmount = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "MAD" });

type Row = { id: string; reference: string; customer: string; city: string; store: string; amount: string };

export function CarrierPrep({ rows, api, ordersPath }: { rows: Row[]; api: string; ordersPath: string }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean; copy?: string }>();
  const [busy, setBusy] = useState(false);
  const checked = rows.filter((row) => selected.includes(row.id)).map((row) => row.id);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFeedback(undefined);
    try { await action(); }
    catch (error) { setFeedback({ message: error instanceof Error ? error.message : "Impossible de préparer la sélection.", error: true }); }
    finally { setBusy(false); }
  }

  async function copy(id: string) {
    const response = await fetch(`${api}/orders/${encodeURIComponent(id)}/carrier-info`);
    const body = await response.json();
    if (!response.ok) throw new Error(body.error ?? "Copie indisponible.");
    try {
      await navigator.clipboard.writeText(body.text);
      setFeedback({ message: "Informations copiées.", error: false });
    } catch {
      setFeedback({ message: "Sélectionnez et copiez les informations ci-dessous.", error: false, copy: body.text });
    }
  }

  async function download(ids: string[]) {
    const response = await fetch(`${api}/shipping/export`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderIds: ids }),
    });
    if (!response.ok) throw new Error((await response.json()).error ?? "Export indisponible.");
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = "sellflow-expeditions.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback({ message: "Export téléchargé.", error: false });
  }

  return <section className="management-section" aria-label="Préparation des expéditions">
    {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "management-error" : "management-success"}>{feedback.message}</p>}
    {feedback?.copy && <div className="management-form"><label>Informations pour le transporteur
      <textarea readOnly rows={6} value={feedback.copy} onFocus={(event) => event.target.select()} />
    </label></div>}
    <div className="management-actions shipping-toolbar">
      <label className="shipping-select">
        <input type="checkbox" checked={rows.length > 0 && checked.length === rows.length}
          onChange={(event) => setSelected(event.target.checked ? rows.map((row) => row.id) : [])} />
        Sélectionner cette page
      </label>
      <button className="secondary-button" disabled={busy || !checked.length} onClick={() => run(() => download(checked))}>
        <Download size={17} aria-hidden="true" /> Exporter la sélection ({checked.length})
      </button>
    </div>
    <ul className="shipping-orders">{rows.map((row) => <li className="shipping-order" key={row.id}>
      <div className="shipping-order-heading">
        <label className="shipping-select">
          <input type="checkbox" checked={selected.includes(row.id)}
            onChange={(event) => setSelected(event.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))} />
          <OrderReference reference={row.reference} />
        </label>
        <strong>{formatAmount.format(Number(row.amount))}</strong>
      </div>
      <p className="shipping-order-customer"><strong>{row.customer}</strong><span>{row.city} · {row.store}</span></p>
      <div className="management-actions shipping-order-actions">
        <Link className="primary-button" href={ordersPath + "/" + row.id + "#expedition"}>
          <Truck size={17} aria-hidden="true" /> Préparer l’expédition
        </Link>
        <button className="secondary-button" disabled={busy} onClick={() => run(() => copy(row.id))}>
          <ClipboardCopy size={16} aria-hidden="true" /> Copier les informations pour le transporteur
        </button>
        <button className="quiet-button" disabled={busy} onClick={() => run(() => download([row.id]))}>
          <Download size={16} aria-hidden="true" /> Exporter le CSV
        </button>
      </div>
    </li>)}</ul>
  </section>;
}
