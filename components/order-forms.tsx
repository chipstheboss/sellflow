"use client";

import { useConfirmation } from "./ui/confirmation";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { submitJson } from "@/lib/client/json";
import { money } from "@/lib/orders/rules";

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
  codAmount: string; externalReference: string | null; internalNote: string | null; verifiedEmail?: boolean; pricingLocked?: boolean;
  items: { label: string; quantity: number; unitPrice: string }[];
};

type ProductLine = { key: number; productId: string; label: string; quantity: string; unitPrice: string };
type OrderStore = { id: string; name: string; products: { id: string; name: string; price: string }[] };

function productTotal(items: ProductLine[]) {
  let cents = 0n;
  for (const { label, quantity, unitPrice } of items) {
    if (!label.trim() || !/^\d{1,6}$/.test(quantity) || Number(quantity) < 1) return "";
    try {
      cents += BigInt(money(unitPrice, "Prix unitaire", false).replace(".", "")) * BigInt(quantity);
    } catch {
      return "";
    }
  }
  if (cents <= 0n || cents > 99_999_999_999_999n) return "";
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

export function OrderForm({ api, page, stores = [], initial }: {
  api: string; page: string; stores?: OrderStore[]; initial?: Initial;
}) {
  const { run, busy, notice } = useOrderAction();
  const [storeId, setStoreId] = useState(stores.length === 1 ? stores[0].id : "");
  const [items, setItems] = useState<ProductLine[]>(() => (initial?.items ?? [{ label: "", quantity: 1, unitPrice: "" }])
    .map((item, key) => ({ ...item, key, productId: "", quantity: String(item.quantity) })));
  const [codAmount, setCodAmount] = useState(initial?.codAmount ?? null);
  const identity = useRef(items.length);
  const store = stores.find((option) => option.id === storeId);
  const suggestedAmount = productTotal(items);

  function updateLine(key: number, fields: Partial<Omit<ProductLine, "key">>) {
    setItems((rows) => rows.map((row) => row.key === key ? { ...row, ...fields } : row));
  }

  function changeStore(nextId: string) {
    setStoreId(nextId);
    setItems((rows) => rows.map((row) => row.productId ? { ...row, productId: "", label: "", unitPrice: "" } : row));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const payload = Object.fromEntries(values);
    const lines = items.map(({ productId, label, quantity, unitPrice }) => ({
      label, quantity, unitPrice, ...(productId ? { productId } : {}),
    }));
    await run<{ id: string }>(api, initial ? "PATCH" : "POST", { ...payload, items: lines },
      "Commande enregistrée.", initial ? undefined : (data) => `${page}/${data.id}?created=1`);
  }
  return <form className="account-form management-form" onSubmit={submit}>
    <p>Champs obligatoires : nom, téléphone, ville, adresse, produit, quantité, prix unitaire et montant COD. À la création, choisissez aussi une boutique.</p>
    {!initial && <label>Boutique <select name="storeId" required value={storeId} onChange={(event) => changeStore(event.target.value)}>
      <option value="">Choisir une boutique active</option>
      {stores.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
    </select></label>}
    <fieldset className="management-box"><legend>Client et livraison</legend>
      <div className="management-grid">
        <label>Nom du client <input name="name" required minLength={2} maxLength={120} defaultValue={initial?.name} /></label>
        <label>Téléphone <input name="phone" type="tel" required maxLength={35} defaultValue={initial?.phone} /></label>
        <label>{initial?.verifiedEmail ? "E-mail vérifié du client" : "E-mail du client"}
          <input name="email" type="email" maxLength={254} defaultValue={initial?.email ?? ""} readOnly={initial?.verifiedEmail} />
          <small>Facultatif ; nécessaire pour les messages par e-mail.</small>
        </label>
        <label>Ville <input name="city" required minLength={2} maxLength={100} defaultValue={initial?.city} /></label>
        <label>Adresse de livraison <input name="address" required minLength={3} maxLength={240} defaultValue={initial?.address} /></label>
      </div>
    </fieldset>
    {initial?.pricingLocked && <p>Les articles et le montant COD sont verrouillés après confirmation. Les coordonnées et la note restent modifiables avant expédition.</p>}
    <fieldset className="management-box" disabled={initial?.pricingLocked}><legend>Produits</legend>
      {items.map((item, index) => <div key={item.key} className="account-form management-form">
        {!initial && <label>Catalogue · produit {index + 1}
          <select disabled={!store?.products.length} value={item.productId} onChange={(event) => {
            const product = store?.products.find((option) => option.id === event.target.value);
            updateLine(item.key, { productId: product?.id ?? "", label: product?.name ?? "", unitPrice: product?.price ?? "" });
          }}>
            <option value="">{!store ? "Choisissez d’abord une boutique" : store.products.length ? "Saisie libre ou choix du catalogue" : "Aucun produit disponible dans le catalogue"}</option>
            {store?.products.map(({ id, name, price }) => <option key={id} value={id}>{name} · {price} MAD</option>)}
          </select>
        </label>}
        <div className="management-grid">
          <label>Produit {index + 1} <input maxLength={160} required value={item.label} readOnly={!!item.productId}
            onChange={(event) => updateLine(item.key, { label: event.target.value })} /></label>
          <label>Quantité {index + 1} <input type="number" min={1} max={999999} required value={item.quantity}
            onChange={(event) => updateLine(item.key, { quantity: event.target.value })} /></label>
          <label>Prix unitaire {index + 1} (MAD) <input inputMode="decimal" required value={item.unitPrice} readOnly={!!item.productId}
            onChange={(event) => updateLine(item.key, { unitPrice: event.target.value })} /></label>
          {items.length > 1 && <button className="secondary-button" type="button" onClick={() => setItems((rows) => rows.filter((row) => row.key !== item.key))}>Retirer le produit {index + 1}</button>}
        </div>
      </div>)}
      <button className="secondary-button" type="button" disabled={items.length >= 50} onClick={() => {
        const key = identity.current++;
        setItems((rows) => [...rows, { key, productId: "", label: "", quantity: "1", unitPrice: "" }]);
      }}>Ajouter un produit</button>
    </fieldset>
    <div className="management-grid">
      <div className="account-form management-form">
        <label>Montant COD (MAD) <input name="codAmount" inputMode="decimal" required readOnly={initial?.pricingLocked} value={codAmount ?? suggestedAmount}
          onChange={(event) => setCodAmount(event.target.value)} /></label>
        {!initial && codAmount !== null && suggestedAmount && <div className="management-actions">
          <button className="secondary-button" type="button" onClick={() => setCodAmount(null)}>Utiliser le total des produits</button>
        </div>}
      </div>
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
