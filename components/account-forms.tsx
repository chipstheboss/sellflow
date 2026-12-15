"use client";

import { membershipRoles } from "@/lib/auth/roles";

import { useConfirmation } from "./ui/confirmation";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { submitJson } from "@/lib/client/json";

export function CompanyForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    setBusy(true);
    setError("");
    try {
      const data = await submitJson<{ path?: string }>("/api/companies", { name });
      router.replace(data.path ?? "/accueil");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="account-form" onSubmit={submit}>
      <label htmlFor="company-name">Nom de l’entreprise</label>
      <input id="company-name" name="name" required minLength={2} maxLength={100} autoComplete="organization" />
      {error && <p role="alert">{error}</p>}
      <button className="primary-button" disabled={busy}>Créer mon entreprise</button>
    </form>
  );
}

export function InvitationForm({ companyId }: { companyId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { email, role } = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setMessage("");
    setLink("");
    try {
      const data = await submitJson<{ link?: string }>(`/api/companies/${encodeURIComponent(companyId)}/invitations`, { email, role });
      setLink(data.link ?? "");
      setMessage(data.link ? "Envoi non confirmé. Partagez ce lien avec le destinataire." : "Invitation acceptée par le serveur e-mail. Si elle tarde, demandez au destinataire de vérifier ses indésirables.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="account-form" onSubmit={submit}>
      <label htmlFor="invite-email">Adresse e-mail du destinataire</label>
      <input id="invite-email" name="email" type="email" autoComplete="off" required maxLength={254} />
      <label htmlFor="invite-role">Rôle</label>
      <select id="invite-role" name="role" defaultValue="AGENT">
        {Object.entries(membershipRoles).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
      </select>
      <button className="primary-button" disabled={busy}>Envoyer l’invitation</button>
      {message && <p role="status">{message}</p>}
      {link && <input readOnly aria-label="Lien d’invitation" value={link} />}
    </form>
  );
}

const invitationStorageKey = "sellflow-invitation";
const invitationTokenPattern = /^[A-Za-z0-9_-]{43}$/;

function readInvitationToken() {
  const received = window.location.hash.slice(1);
  return invitationTokenPattern.test(received) ? received : sessionStorage.getItem(invitationStorageKey) ?? "";
}

function subscribeToInvitation(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function AcceptInvitation({ email }: { email: string | null }) {
  const router = useRouter();
  const token = useSyncExternalStore(subscribeToInvitation, readInvitationToken, () => null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const received = window.location.hash.slice(1);
    if (invitationTokenPattern.test(received)) {
      sessionStorage.setItem(invitationStorageKey, received);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [token]);
  async function accept() {
    setBusy(true);
    setMessage("");
    try {
      const data = await submitJson<{ path?: string }>("/api/invitations/accept", { token });
      sessionStorage.removeItem(invitationStorageKey);
      router.replace(data.path ?? "/accueil");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }
  if (token === null) return <p>Lecture de l’invitation…</p>;
  if (!token) return <p>Ouvrez le lien reçu par e-mail.</p>;
  if (!email) return <Link className="primary-button" href="/connexion?next=%2Finvitation">Se connecter pour continuer</Link>;
  return (
    <div className="account-form">
      <p>Connecté avec {email}.</p>
      <button className="primary-button" onClick={accept} disabled={busy}>Accepter l’invitation</button>
      {message && <p role="alert">{message}</p>}
    </div>
  );
}

export function CompanyStatusButton({ companyId, status }: { companyId: string; status: "ACTIVE" | "SUSPENDED" }) {
  const confirm = useConfirmation();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const target = status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
  return (
    <div>
      <button className="secondary-button" disabled={busy} onClick={async () => {
        if (!await confirm(target === "SUSPENDED"
          ? "Suspendre cet espace ? Ses opérations seront bloquées et ses tâches seront reportées."
          : "Réactiver cet espace et reprendre ses tâches ?")) return;
        setBusy(true);
        setError("");
        try {
          await submitJson(`/api/admin/companies/${encodeURIComponent(companyId)}`, { status: target }, "PATCH");
          router.refresh();
        } catch (error) {
          setError(error instanceof Error ? error.message : "Une erreur est survenue.");
        } finally {
          setBusy(false);
        }
      }}>{target === "SUSPENDED" ? "Suspendre" : "Réactiver"}</button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
