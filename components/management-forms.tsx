"use client";

import type { MembershipRole } from "@prisma/client";
import { membershipRoles } from "@/lib/auth/roles";

import { useConfirmation } from "./ui/confirmation";
import type { MessageChannel } from "@prisma/client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { submitJson } from "@/lib/client/json";
import { defaultTemplateBodies, storeLogoLimit, templateLabels, templateVariables, type TemplateChannel, type TemplateKind } from "@/lib/management/config";

type Feedback = { type: "status" | "alert"; text: string };
function FeedbackMessage({ feedback }: { feedback: Feedback | null }) {
  if (!feedback) return null;
  return <p className={feedback.type === "alert" ? "management-error" : "management-success"} role={feedback.type}>{feedback.text}</p>;
}

function useSave() {
  const router = useRouter();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);

  async function save<T>(url: string, method: string, input: object, message: string, next?: (data: T) => string) {
    setBusy(true);
    setFeedback(null);
    try {
      const data = await submitJson<T>(url, input, method);
      setFeedback({ type: "status", text: message });
      if (next) router.push(next(data));
      router.refresh();
    } catch (error) {
      setFeedback({ type: "alert", text: error instanceof Error ? error.message : "Une erreur est survenue." });
    } finally {
      setBusy(false);
    }
  }
  return { feedback, busy, save };
}

export function CompanyNameForm({ endpoint, name }: { endpoint: string; name: string }) {
  const { save, feedback, busy } = useSave();
  return <form className="account-form" onSubmit={(event) => {
    event.preventDefault();
    void save(endpoint, "PATCH", { name: new FormData(event.currentTarget).get("name") }, "Nom de l’entreprise enregistré.");
  }}>
    <label htmlFor="management-company-name">Nom de l’entreprise</label>
    <input id="management-company-name" name="name" defaultValue={name} minLength={2} maxLength={100} required />
    <button className="primary-button" disabled={busy}>Enregistrer l’entreprise</button>
    <FeedbackMessage feedback={feedback} />
  </form>;
}

type StoreProfile = {
  id: string; name: string; address: string; city: string; contactEmail: string; contactPhone: string;
  logoUrl: string | null; senderName: string | null; confirmationChannels: MessageChannel[]; active: boolean;
};

export function StoreForm({ apiBase, pageBase, profile, whatsapp, simulation }: { apiBase: string; pageBase: string; profile?: StoreProfile; simulation?: boolean; whatsapp?: boolean }) {
  const { save, feedback, busy } = useSave();
  const [logo, setLogo] = useState(profile?.logoUrl ?? "");
  const [fileNotice, setFileNotice] = useState<Feedback | null>(null);
  const [readingLogo, setReadingLogo] = useState(false);
  const endpoint = profile ? `${apiBase}/${profile.id}` : apiBase;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await save<{ id: string }>(endpoint, profile ? "PATCH" : "POST", {
      ...Object.fromEntries(data),
      logoUrl: logo,
      confirmationChannels: data.getAll("confirmationChannels"),
    }, profile ? "Boutique enregistrée." : "Boutique créée.", profile ? undefined : (result) => `${pageBase}/${result.id}?created=1`);
  }

  return <form className="account-form management-form" onSubmit={submit}>
    <div className="management-grid">
      <label>Nom de la boutique <input name="name" defaultValue={profile?.name} minLength={2} maxLength={100} required /></label>
      <label>Ville <input name="city" defaultValue={profile?.city} minLength={2} maxLength={100} required /></label>
      <label>Adresse <input name="address" defaultValue={profile?.address} minLength={3} maxLength={240} required /></label>
      <label>Téléphone <input name="contactPhone" type="tel" defaultValue={profile?.contactPhone} maxLength={30} required /></label>
      <label>E-mail de contact <input name="contactEmail" type="email" defaultValue={profile?.contactEmail} maxLength={254} required /></label>
      <label>Devise <input value="MAD" readOnly /></label>
    </div>
    <fieldset className="management-box">
      <legend>Logo</legend>
      <p className="text-sm text-muted">Le logo enregistré s’affiche en haut de la vitrine publique.</p>
      <label>URL du logo <input type="url" value={logo.startsWith("data:") ? "" : logo} maxLength={2048}
        onChange={(event) => { setLogo(event.target.value); setFileNotice(null); }} /></label>
      <label>Téléverser une image <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => {
        const input = event.currentTarget;
        const file = input.files?.[0];
        if (!file) return;
        input.value = "";
        if (file.size > storeLogoLimit || !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
          setFileNotice({ type: "alert", text: "Choisissez un logo PNG, JPEG, GIF ou WebP de 256 Kio maximum." });
          return;
        }
        const reader = new FileReader();
        setReadingLogo(true);
        reader.onload = () => {
          setReadingLogo(false);
          if (typeof reader.result === "string") {
            setLogo(reader.result);
            setFileNotice({ type: "status", text: "Image sélectionnée." });
          }
        };
        reader.onerror = () => { setReadingLogo(false); setFileNotice({ type: "alert", text: "Image illisible." }); };
        reader.readAsDataURL(file);
      }} /></label>
      {logo && <div className="management-actions">
        {/^(?:https?:\/\/|data:image\/)/i.test(logo) && <Image src={logo} alt="Aperçu du logo" width={64} height={64} unoptimized referrerPolicy="no-referrer" />}
        <button className="secondary-button" type="button" onClick={() => { setLogo(""); setFileNotice(null); }}>Retirer le logo</button>
      </div>}
      <FeedbackMessage feedback={fileNotice} />
    </fieldset>
    <fieldset className="management-box">
      <legend>Confirmation des commandes</legend>
      <label>Nom d’expéditeur <input name="senderName" defaultValue={profile?.senderName ?? ""} maxLength={60} /></label>
      <div className="management-actions">
        <label className="management-check"><input type="checkbox" name="confirmationChannels" value="EMAIL"
          defaultChecked={profile ? profile.confirmationChannels.includes("EMAIL") : true} /> E-mail</label>
        {simulation && <label className="management-check"><input type="checkbox" name="confirmationChannels" value="SMS"
          defaultChecked={profile?.confirmationChannels.includes("SMS")} /> SMS simulé</label>}
        {(whatsapp || profile?.confirmationChannels.includes("WHATSAPP")) && <label className="management-check">
          <input type="checkbox" name="confirmationChannels" value="WHATSAPP" defaultChecked={profile?.confirmationChannels.includes("WHATSAPP")} /> WhatsApp
        </label>}
      </div>
    </fieldset>
    <button className="primary-button" disabled={busy || readingLogo}>{profile ? "Enregistrer la boutique" : "Créer la boutique"}</button>
    <FeedbackMessage feedback={feedback} />
  </form>;
}

export function ToggleStore({ endpoint, active }: { endpoint: string; active: boolean }) {
  const confirm = useConfirmation();
  const { save, feedback, busy } = useSave();
  return <div className="management-actions">
    <button className="secondary-button" type="button" disabled={busy} onClick={async () => {
      if (!await confirm(active ? "Désactiver cette boutique ? Ses commandes existantes resteront consultables." : "Réactiver cette boutique ?")) return;
      void save(endpoint, "PATCH", { active: !active }, active ? "Boutique désactivée." : "Boutique réactivée.");
    }}>{active ? "Désactiver la boutique" : "Réactiver la boutique"}</button>
    <FeedbackMessage feedback={feedback} />
  </div>;
}

type Carrier = { id: string; name: string; websiteUrl: string | null; trackingUrlTemplate: string | null; notes: string | null; active: boolean };
export function CarrierEditor({ endpoint, carrier }: { endpoint: string; carrier?: Carrier }) {
  const { save, feedback, busy } = useSave();
  const address = carrier ? `${endpoint}/${carrier.id}` : endpoint;
  const confirm = useConfirmation();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await save(address, carrier ? "PATCH" : "POST", Object.fromEntries(new FormData(event.currentTarget)),
      carrier ? "Transporteur enregistré." : "Transporteur ajouté.");
  }
  return <form className="account-form management-form" onSubmit={submit}>
    <div className="management-grid">
      <label>Nom du transporteur <input name="name" defaultValue={carrier?.name} required minLength={2} maxLength={100} /></label>
      <label>Site web <input name="websiteUrl" type="url" defaultValue={carrier?.websiteUrl ?? ""} maxLength={2048} /></label>
      <label>URL de suivi <input name="trackingUrlTemplate" defaultValue={carrier?.trackingUrlTemplate ?? ""}
        placeholder="https://exemple.test/suivi/{trackingNumber}" maxLength={2048} /></label>
      <label>Notes <textarea name="notes" defaultValue={carrier?.notes ?? ""} maxLength={500} rows={2} /></label>
    </div>
    <div className="management-actions">
      <button className="primary-button" disabled={busy}>{carrier ? "Enregistrer le transporteur" : "Ajouter un transporteur"}</button>
      {carrier && <button className="secondary-button" type="button" disabled={busy} onClick={async () => {
        if (!await confirm(carrier.active ? "Désactiver ce transporteur ?" : "Réactiver ce transporteur ?")) return;
        void save(address, "PATCH", { active: !carrier.active }, carrier.active ? "Transporteur désactivé." : "Transporteur réactivé.");
      }}>{carrier.active ? "Désactiver le transporteur" : "Réactiver le transporteur"}</button>}
    </div>
    <FeedbackMessage feedback={feedback} />
  </form>;
}

export function TemplateEditor({ endpoint, channel, kind, template }: {
  endpoint: string; channel: TemplateChannel; kind: TemplateKind; template?: { subject: string | null; body: string };
}) {
  const { save, feedback, busy } = useSave();
  return <form className="account-form management-form" onSubmit={(event) => {
    event.preventDefault();
    void save(`${endpoint}/${channel}/${kind}`, "PUT", Object.fromEntries(new FormData(event.currentTarget)), "Modèle enregistré.");
  }}>
    {channel === "EMAIL" && <label>Objet
      <input name="subject" defaultValue={template?.subject ?? templateLabels[kind]} required minLength={2} maxLength={140} />
    </label>}
    <label>Message
      <textarea name="body" rows={4} defaultValue={template?.body ?? defaultTemplateBodies[kind]} required minLength={2}
        maxLength={channel === "SMS" ? 600 : 5000} />
    </label>
    <p className="auth-hint">Variables utilisables : {[...templateVariables, ...(kind === "THANK_YOU" ? [] : ["confirmationLink"])].map((variable) => `{{${variable}}}`).join(", ")}.</p>
    <button className="primary-button" disabled={busy}>Enregistrer le modèle</button>
    <FeedbackMessage feedback={feedback} />
  </form>;
}

type Member = { id: string; role: MembershipRole; active: boolean };
export function MemberEditor({ endpoint, member }: { endpoint: string; member: Member }) {
  const confirm = useConfirmation();
  const { save, busy, feedback } = useSave();
  const [role, setRole] = useState(member.role);
  async function updateRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (role === member.role || !await confirm("Modifier les permissions de ce membre ?")) return;
    void save(endpoint, "PATCH", { role }, "Rôle enregistré.");
  }
  return <form className="account-form" onSubmit={updateRole}>
    <label>Rôle <select value={role} onChange={(event) => setRole(event.target.value as Member["role"])}>
      {Object.entries(membershipRoles).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
    </select></label>
    <div className="management-actions">
      <button className="secondary-button" disabled={busy || role === member.role}>Modifier le rôle</button>
      <button className="secondary-button" type="button" disabled={busy} onClick={async () => {
        if (!await confirm(member.active ? "Désactiver l’accès de ce membre ? Son historique sera conservé." : "Réactiver l’accès de ce membre ?")) return;
        void save(endpoint, "PATCH", { active: !member.active },
          member.active ? "Accès désactivé." : "Accès réactivé.");
      }}>{member.active ? "Désactiver le membre" : "Réactiver le membre"}</button>
    </div>
    <FeedbackMessage feedback={feedback} />
  </form>;
}

export function RevokeInvitation({ endpoint }: { endpoint: string }) {
  const confirm = useConfirmation();
  const { save, busy, feedback } = useSave();
  return <div className="management-actions">
    <button className="secondary-button" disabled={busy} onClick={async () => {
      if (await confirm("Révoquer cette invitation ? Le lien ne pourra plus être accepté.")) {
        void save(endpoint, "DELETE", {}, "Invitation révoquée.");
      }
    }}>Révoquer</button>
    <FeedbackMessage feedback={feedback} />
  </div>;
}
