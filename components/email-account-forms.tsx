"use client";

import type { RegistrationRole } from "@prisma/client";
import { useState, type FormEvent } from "react";
import { GoogleButton } from "@/components/auth-controls";
import { submitJson } from "@/lib/client/json";

function messageFor(error: unknown) {
  return error instanceof Error ? error.message : "Une erreur est survenue.";
}

export function EmailSignIn({ next }: { next: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setMessage("");
    try {
      const { path } = await submitJson<{ path: string }>("/api/connexion", { ...values, next });
      window.location.assign(path);
    } catch (error) {
      setMessage(messageFor(error));
      setBusy(false);
    }
  }

  return <form className="account-form" onSubmit={login}>
    <h2 className="font-semibold">Connexion par e-mail</h2>
    <label>Adresse e-mail <input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
    <label>Mot de passe SellFlow <input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>
    <button className="primary-button" disabled={busy}>{busy ? "Connexion…" : "Se connecter par e-mail"}</button>
    {message && <p className="management-error" role="alert">{message}</p>}
  </form>;
}

export function EmailRegistrationForm({ next, contextual, google }: { next: string; contextual: boolean; google: boolean }) {
  const [role, setRole] = useState<RegistrationRole>(next === "/invitation" ? "DRIVER" : "CLIENT");
  const googlePath = contextual ? next : { CLIENT: "/boutiques", SELLER: "/accueil", DRIVER: "/rejoindre" }[role];
  const [challenge, setChallenge] = useState<{ id: string; email: string }>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean }>();

  async function send(action: "start" | "verify" | "resend", fields: Record<string, FormDataEntryValue> = {}) {
    if (busy) return;
    setBusy(true);
    setNotice(undefined);
    try {
      const result = await submitJson<{ challengeId?: string; path?: string }>("/api/inscription", {
        ...fields, action, challengeId: challenge?.id, next,
      });
      if (result.path) {
        window.location.assign(result.path);
        return;
      }
      if (action === "start" && result.challengeId) {
        setChallenge({ id: result.challengeId, email: String(fields.email).trim() });
      }
      if (action === "resend") setNotice({ text: "Un nouveau code a été demandé.", error: false });
    } catch (error) {
      setNotice({ text: messageFor(error), error: true });
    } finally { setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(challenge ? "verify" : "start", Object.fromEntries(new FormData(event.currentTarget)));
  }

  return <form className="account-form" key={challenge?.id ?? "start"} onSubmit={submit}>
    {challenge ? <>
      <h2 className="font-semibold">Vérifier votre adresse</h2>
      <p>Entrez le code à 6 chiffres envoyé à <strong className="break-all">{challenge.email}</strong>. Il est valable 10 minutes.</p>
      <label>Code de vérification <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>
      <button className="primary-button" disabled={busy}>Vérifier et créer mon compte</button>
      <div className="management-actions">
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void send("resend")}>Renvoyer le code</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => {
          setChallenge(undefined);
          setNotice(undefined);
        }}>Changer d’adresse</button>
      </div>
      <p className="text-sm">Vous avez déjà un compte avec cette adresse ? Connectez-vous avec votre méthode habituelle.</p>
    </> : <>
      <label>Nom complet <input name="name" autoComplete="name" required minLength={2} maxLength={100} /></label>
      <label>Adresse e-mail <input name="email" type="email" autoComplete="email" placeholder="vous@gmail.com" required maxLength={254} /></label>
      <label>Profil <select name="role" value={role} onChange={(event) => setRole(event.target.value as RegistrationRole)}>
        <option value="CLIENT">Client</option>
        <option value="SELLER">Vendeur</option>
        <option value="DRIVER">Livreur</option>
      </select></label>
      <label>Créer un mot de passe SellFlow <input name="password" type="password" autoComplete="new-password"
        minLength={15} maxLength={128} aria-describedby="password-requirements" required /></label>
      <p id="password-requirements" className="text-sm">Au moins 15 caractères.</p>
      <button className="primary-button" disabled={busy}>{busy ? "Envoi du code…" : "Envoyer mon code"}</button>
      {google && <GoogleButton enabled callbackUrl={googlePath} />}
    </>}
    {notice && <p className={notice.error ? "management-error" : "management-success"} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
  </form>;
}
