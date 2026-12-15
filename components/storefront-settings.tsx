"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { submitJson } from "@/lib/client/json";
import { productPhotoLimit, productPhotoTypes } from "@/lib/product-photo";
import type { StorefrontApproval } from "@prisma/client";
import type { CatalogueProduct } from "@/services/storefront";

export function StorefrontSettings({ api, path, catalogue }: {
  api: string; path: string; catalogue: { published: boolean; active: boolean; approval: StorefrontApproval; products: CatalogueProduct[] };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string }>();

  async function toggle() {
    setBusy(true);
    setNotice(undefined);
    try {
      await submitJson(api, { published: !catalogue.published }, "PATCH");
      setNotice({ error: false, text: catalogue.published ? "Vitrine retirée." : "Vitrine publiée." });
      router.refresh();
    } catch (error) {
      setNotice({ error: true, text: error instanceof Error ? error.message : "Impossible de modifier la publication." });
    } finally {
      setBusy(false);
    }
  }

  return <section className="management-section" aria-labelledby="storefront-heading">
    <div className="management-actions management-between">
      <h2 id="storefront-heading">Vitrine publique</h2>
      <span>{!catalogue.active ? "Boutique désactivée" : catalogue.published ? "Publiée" : "Privée"}</span>
    </div>
    <p>Les clients commandent les produits disponibles et reçoivent automatiquement un e-mail de confirmation.</p>
    {!catalogue.published && catalogue.approval !== "APPROVED" && <p role="status">
      {catalogue.approval === "PENDING" ? "Publication en attente de validation par l’administrateur." : "Publication refusée par l’administrateur."}
    </p>}
    <div className="management-actions">
      <button type="button" className="secondary-button" disabled={busy || (!catalogue.published && (!catalogue.active || catalogue.approval !== "APPROVED"))} onClick={toggle}>
        {catalogue.published ? "Retirer la vitrine" : "Publier la vitrine"}
      </button>
      {catalogue.published && catalogue.active && <Link href={path}>Ouvrir la vitrine publique</Link>}
    </div>
    {notice && <p className={notice.error ? "management-error" : "management-success"} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
    <h3>Catalogue</h3>
    {catalogue.products.map((product) => <details key={product.id} className="management-box">
      <summary>{product.name} · {product.price} MAD · {product.active ? "Disponible" : "Masqué"}</summary>
      <ProductForm api={api} product={product} />
    </details>)}
    <details className="management-box" open={!catalogue.products.length}>
      <summary>Nouveau produit</summary>
      <ProductForm api={api} />
    </details>
  </section>;
}

type PhotoDraft = { imageUrl: string; photoFile?: string | null; fileName?: string };

async function preparePhoto(file: File) {
  if (!productPhotoTypes.includes(file.type)) throw new Error("Choisissez une photo JPEG, PNG ou WebP.");
  if (file.size > 15 * 1024 * 1024) throw new Error("Choisissez une photo de 15 Mio maximum.");
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Impossible de préparer la photo.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL("image/webp", 0.84);
    if (result === "data:," || result.length > Math.ceil(productPhotoLimit / 3) * 4 + 32) {
      throw new Error("L’image est trop volumineuse. Essayez une photo plus légère.");
    }
    return result;
  } finally {
    image.close();
  }
}

function ProductForm({ api, product }: { api: string; product?: CatalogueProduct }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string }>();
  const [preparing, setPreparing] = useState(false);
  const [savedPhoto, setSavedPhoto] = useState(product);
  const [draft, setDraft] = useState<PhotoDraft>();
  const [photoVersion, setPhotoVersion] = useState(0);
  const storedPreview = savedPhoto?.hasPhoto
    ? `${api}/${encodeURIComponent(savedPhoto.id)}/photo?v=${photoVersion}` : savedPhoto?.imageUrl;
  const preview = draft ? draft.photoFile : storedPreview;

  async function selectPhoto(file: File) {
    setPreparing(true);
    setNotice(undefined);
    try {
      setDraft({ imageUrl: "", photoFile: await preparePhoto(file), fileName: file.name });
    } catch (error) {
      setNotice({ error: true, text: error instanceof Error ? error.message : "Impossible de lire la photo." });
    } finally {
      setPreparing(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preparing || busy) return;
    setNotice(undefined);
    setBusy(true);
    const form = event.currentTarget;
    const fields = new FormData(form);
    try {
      const result = await submitJson<CatalogueProduct>(api, {
        productId: product?.id, name: fields.get("name"), description: fields.get("description"),
        price: fields.get("price"), imageUrl: draft?.imageUrl, photoFile: draft?.photoFile, active: fields.get("active") === "on",
      }, product ? "PATCH" : "POST");
      setDraft(undefined);
      if (product && draft) {
        setSavedPhoto(result);
        setPhotoVersion((version) => version + 1);
      }
      if (!product) form.reset();
      setNotice({ error: false, text: product ? "Produit mis à jour." : "Produit ajouté." });
      router.refresh();
    } catch (error) {
      setNotice({ error: true, text: error instanceof Error ? error.message : "Impossible d’enregistrer le produit." });
    } finally {
      setBusy(false);
    }
  }

  return <form className="account-form management-form" onSubmit={save}>
    <label>Nom du produit <input name="name" maxLength={160} defaultValue={product?.name} required /></label>
    <label>Description <textarea name="description" maxLength={1000} rows={3} defaultValue={product?.description ?? ""} /></label>
    <label>Prix (MAD) <input name="price" inputMode="decimal" defaultValue={product?.price} required /></label>
    <fieldset className="management-box">
      <legend>Photo du produit</legend>
      <label>Téléverser une photo
        <input type="file" accept={productPhotoTypes.join(",")} disabled={busy || preparing} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void selectPhoto(file);
        }} />
      </label>
      <label>Lien HTTPS de la photo
        <input inputMode="url" maxLength={2048} value={draft?.imageUrl ?? savedPhoto?.imageUrl ?? ""} disabled={busy || preparing}
          onChange={(event) => setDraft({ imageUrl: event.currentTarget.value })} />
      </label>
      {preparing && <p role="status">Préparation de la photo…</p>}
      {draft?.fileName && <p className="break-words text-sm text-muted">{draft.fileName}</p>}
      {(preview || (draft?.imageUrl ?? savedPhoto?.imageUrl)) && <div className="management-actions">
        {preview && <Image src={preview} alt="Aperçu de la photo du produit" width={128} height={96}
          className="h-24 w-32 object-contain" unoptimized referrerPolicy="no-referrer" />}
        <button type="button" className="secondary-button" disabled={busy || preparing}
          onClick={() => setDraft({ imageUrl: "", photoFile: null })}>Retirer la photo</button>
      </div>}
    </fieldset>
    <label className="!flex items-center gap-2"><input name="active" type="checkbox" defaultChecked={product?.active ?? true} /> Disponible à la commande</label>
    <button type="submit" className="primary-button" disabled={busy || preparing}>{product ? "Enregistrer le produit" : "Ajouter le produit"}</button>
    {notice && <p className={notice.error ? "management-error" : "management-success"} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
  </form>;
}
