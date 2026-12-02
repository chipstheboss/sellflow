"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

async function submitJson(url: string, input: object, method = "POST") {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await response.json() as { path?: string; error?: string; link?: string };
  if (!response.ok) throw new Error(data.error ?? "Une erreur est survenue.");
  return data;
}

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
      const data = await submitJson("/api/companies", { name });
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
      const data = await submitJson(`/api/companies/${encodeURIComponent(companyId)}/invitations`, { email, role });
      setLink(data.link ?? "");
      setMessage(data.link ? "Envoi non confirmé. Partagez ce lien avec le destinataire." : "Invitation envoyée.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="account-form" onSubmit={submit}>
      <label htmlFor="invite-email">Adresse Google du destinataire</label>
      <input id="invite-email" name="email" type="email" autoComplete="off" required maxLength={254} />
      <label htmlFor="invite-role">Rôle</label>
      <select id="invite-role" name="role"><option value="AGENT">Agent</option><option value="MERCHANT">Commerçant</option></select>
      <button className="primary-button" disabled={busy}>Envoyer l’invitation</button>
      {message && <p role="status">{message}</p>}
      {link && <input readOnly aria-label="Lien d’invitation" value={link} />}
    </form>
  );
}

export function AcceptInvitation({ email }: { email: string | null }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const received = window.location.hash.slice(1);
    if (/^[A-Za-z0-9_-]{43}$/.test(received)) {
      sessionStorage.setItem("sellflow-invitation", received);
      window.history.replaceState(null, "", window.location.pathname);
    }
    setToken(sessionStorage.getItem("sellflow-invitation") ?? "");
  }, []);
  async function accept() {
    setBusy(true);
    setMessage("");
    try {
      const data = await submitJson("/api/invitations/accept", { token });
      sessionStorage.removeItem("sellflow-invitation");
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
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const target = status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
  return (
    <div>
      <button className="secondary-button" disabled={busy} onClick={async () => {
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
