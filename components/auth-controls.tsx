"use client";

import { signIn, signOut } from "next-auth/react";
import { useState } from "react";

export function GoogleButton({ callbackUrl, enabled }: { callbackUrl: string; enabled: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button className="auth-google" type="button" disabled={!enabled || busy} onClick={async () => {
      setBusy(true);
      try { await signIn("google", { callbackUrl }); } finally { setBusy(false); }
    }}>
      <span className="auth-google-mark" aria-hidden="true">G</span>
      {busy ? "Connexion en cours…" : "Continuer avec Google"}
    </button>
  );
}

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button className="secondary-button" type="button" disabled={busy} onClick={async () => {
      setBusy(true);
      try { await signOut({ callbackUrl: "/connexion" }); } finally { setBusy(false); }
    }}>Se déconnecter</button>
  );
}
