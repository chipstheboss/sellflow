"use client";

import { useConfirmation } from "./ui/confirmation";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { submitJson } from "@/lib/client/json";

function useOrderAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error?: boolean; text: string }>();
  async function run<T>(url: string, method: string, body: object, success: string, next?: (data: T) => string) {
    setNotice(undefined);
    setBusy(true);
    try {
      const data = await submitJson<T>(url, body, method);
      if (next) router.push(next(data));
      else setNotice({ text: success });
      router.refresh();
    } catch (error) {
      setNotice({ error: true, text: error instanceof Error ? error.message : "Une erreur est survenue." });
    } finally {
      setBusy(false);
    }
  }
  return { busy, notice, run };
}

function Notice({ value }: { value?: { error?: boolean; text: string } }) {
  return value ? <p className={value.error ? "management-error" : "management-success"} role={value.error ? "alert" : "status"}>{value.text}</p> : null;
}

type Initial = {
  storeId: string; name: string; phone: string; email: string | null; address: string; city: string;
  codAmount: string; externalReference: string | null; internalNote: string | null;
  items: { label: string; quantity: number; unitPrice: string }[];
};

export function OrderForm({ api, page, stores = [], initial }: {
  api: string; page: string; stores?: { id: string; name: string }[]; initial?: Initial;
}) {
  const { run, busy, notice } = useOrderAction();
  const [items, setItems] = useState(() => (initial?.items ?? [{ label: "", quantity: 1, unitPrice: "" }])
    .map((item, key) => ({ ...item, key })));
  const identity = useRef(items.length);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const payload = Object.fromEntries(values);
    const lines = values.getAll("label").map((label, i) => ({
      label, quantity: values.getAll("quantity")[i], unitPrice: values.getAll("unitPrice")[i],
    }));
    await run<{ id: string }>(api, initial ? "PATCH" : "POST", { ...payload, items: lines },
      "Commande enregistrée.", initial ? undefined : (data) => `${page}/${data.id}?created=1`);
  }
  return <form className="account-form management-form" onSubmit={submit}>
    {!initial && <label>Boutique <select name="storeId" required>
      <option value="">Choisir une boutique active</option>
      {stores.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
    </select></label>}
    <fieldset className="management-box"><legend>Client et livraison</legend>
      <div className="management-grid">
        <label>Nom du client <input name="name" required minLength={2} maxLength={120} defaultValue={initial?.name} /></label>
        <label>Téléphone <input name="phone" type="tel" required maxLength={35} defaultValue={initial?.phone} /></label>
        <label>E-mail du client <input name="email" type="email" maxLength={254} defaultValue={initial?.email ?? ""} /></label>
        <label>Ville <input name="city" required minLength={2} maxLength={100} defaultValue={initial?.city} /></label>
        <label>Adresse de livraison <input name="address" required minLength={3} maxLength={240} defaultValue={initial?.address} /></label>
      </div>
    </fieldset>
    <fieldset className="management-box"><legend>Produits</legend>
      {items.map((item, index) => <div className="management-grid" key={item.key}>
        <label>Produit {index + 1} <input name="label" maxLength={160} required defaultValue={item.label} /></label>
        <label>Quantité {index + 1} <input name="quantity" type="number" min={1} max={999999} required defaultValue={item.quantity} /></label>
        <label>Prix unitaire {index + 1} (MAD) <input name="unitPrice" inputMode="decimal" required defaultValue={item.unitPrice} /></label>
        {items.length > 1 && <button className="secondary-button" type="button" onClick={() => setItems((rows) => rows.filter((row) => row.key !== item.key))}>Retirer le produit {index + 1}</button>}
      </div>)}
      <button className="secondary-button" type="button" disabled={items.length >= 50} onClick={() => {
        const key = identity.current++;
        setItems((rows) => [...rows, { key, label: "", quantity: 1, unitPrice: "" }]);
      }}>Ajouter un produit</button>
    </fieldset>
    <div className="management-grid">
      <label>Montant COD (MAD) <input name="codAmount" inputMode="decimal" required defaultValue={initial?.codAmount} /></label>
      <label>Référence externe <input name="externalReference" maxLength={120} defaultValue={initial?.externalReference ?? ""} /></label>
    </div>
    <label>Note interne <textarea name="internalNote" rows={3} maxLength={2000} defaultValue={initial?.internalNote ?? ""} /></label>
    <button className="primary-button" disabled={busy || (!initial && stores.length === 0)}>{initial ? "Enregistrer la commande" : "Créer la commande"}</button>
    <Notice value={notice} />
  </form>;
}

export function OrderNote({ api, note }: { api: string; note: string | null }) {
  const { run, busy, notice } = useOrderAction();
  return <form className="account-form management-form" onSubmit={(event) => {
    event.preventDefault();
    void run(api, "PATCH", { internalNote: new FormData(event.currentTarget).get("internalNote") }, "Note enregistrée.");
  }}>
    <label>Note interne <textarea name="internalNote" rows={2} maxLength={2000} defaultValue={note ?? ""} /></label>
    <button className="secondary-button" disabled={busy}>Enregistrer la note</button>
    <Notice value={notice} />
  </form>;
}

type Agent = { id: string; name: string | null; email: string | null };
export function AssignmentForm({ api, agents, selected, children, orderId }: {
  api: string; agents: Agent[]; selected?: string | null; children?: ReactNode; orderId?: string;
}) {
  const { run, busy, notice } = useOrderAction();
  return <form className="orders-assignment" onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(api, "POST", { orderIds: orderId ? [orderId] : data.getAll("orders"), membershipId: data.get("membership") || null }, "Affectation enregistrée.");
  }}>
    {children}
    <div className="management-actions account-form order-actions">
      <label>Affecter à <select name="membership" defaultValue={selected ?? ""}>
        <option value="">Non affectée</option>
        {agents.map(({ id, name, email }) => <option key={id} value={id}>{name ?? email ?? id}</option>)}
      </select></label>
      <button className="secondary-button" disabled={busy}>Appliquer l’affectation</button>
    </div>
    <Notice value={notice} />
  </form>;
}

export function DecisionForm({ api, pending }: { api: string; pending: boolean }) {
  const confirm = useConfirmation();
  const { run, busy, notice } = useOrderAction();
  return <form className="account-form management-form" onSubmit={async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (await confirm("Enregistrer cette décision d’appel ?")) void run(api, "POST", data, "Décision enregistrée.");
  }}>
    <label>Décision <select name="status" required>
      <option value="CONFIRMED">Confirmée</option><option value="CANCELLED">Annulée</option>
      {pending && <option value="NO_ANSWER">Sans réponse</option>}
    </select></label>
    <label>Note d’appel <textarea name="note" required maxLength={500} rows={2} /></label>
    <button className="primary-button" disabled={busy}>Enregistrer la décision</button>
    <Notice value={notice} />
  </form>;
}

export function ImportForm({ api, page, stores, batch }: {
  api: string; page: string; stores: { id: string; name: string }[]; batch?: { id: string; storeId: string };
}) {
  const { run, busy, notice } = useOrderAction();
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("csv");
    if (!(file instanceof File) || !file.size || file.size > 512 * 1024) {
      setError("Choisissez un fichier CSV de 512 Kio maximum.");
      return;
    }
    setError("");
    await run<{ id: string }>(api, "POST", {
      storeId: batch?.storeId ?? data.get("storeId"), fileName: file.name, csv: await file.text(), batchId: batch?.id,
    }, "Import terminé.", batch ? undefined : (result) => `${page}/${result.id}`);
  }
  return <form className="account-form" onSubmit={submit}>
    {!batch && <label>Boutique <select name="storeId" required>
      <option value="">Choisir une boutique active</option>
      {stores.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></label>}
    <label>Fichier CSV <input name="csv" type="file" accept=".csv,text/csv" required /></label>
    {error && <p className="management-error" role="alert">{error}</p>}
    <button className="primary-button" disabled={busy || (!batch && !stores.length)}>{busy ? "Import en cours…" : batch ? "Relancer ce lot" : "Importer le fichier"}</button>
    <Notice value={notice} />
  </form>;
}
