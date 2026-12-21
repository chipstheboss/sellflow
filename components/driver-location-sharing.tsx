"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { driverLocationInterval } from "@/lib/orders/location";
import { submitJson } from "@/lib/client/json";

type Sharing = { stopped?: boolean; sessionId?: string; timer?: ReturnType<typeof setTimeout> };

class TemporaryGpsError extends Error {}

function currentPosition() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, (error) => {
      reject(error.code === 1 ? new Error("Autorisez la localisation dans votre navigateur pour partager votre position.")
        : new TemporaryGpsError("Recherche du signal GPS…"));
    }, { enableHighAccuracy: true, maximumAge: 5_000, timeout: 12_000 });
  });
}

function stopLocation(api: string, sessionId: string) {
  return fetch(api, {
    method: "DELETE", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId }), keepalive: true,
  }).then((response) => { if (!response.ok) throw new Error("Arrêt non confirmé."); });
}

export function DriverLocationSharing({ api }: { api: string }) {
  const storageKey = "sellflow-location:" + api;
  const share = useRef<Sharing | null>(null);
  const [state, setState] = useState<"idle" | "starting" | "sharing">("idle");
  const [lastSent, setLastSent] = useState("");
  const [error, setError] = useState("");

  const stop = useCallback(() => {
    const current = share.current;
    share.current = null;
    clearTimeout(current?.timer);
    if (current) current.stopped = true;
    return current?.sessionId ? stopLocation(api, current.sessionId) : Promise.resolve();
  }, [api]);

  const start = useCallback(() => {
    if (!navigator.geolocation || !window.isSecureContext) {
      setError("La localisation du navigateur est disponible sur localhost ou via HTTPS.");
      return;
    }
    const current: Sharing = {};
    share.current = current;
    setState("starting");
    setError("");

    let retries = 0;
    async function send() {
      try {
        const { coords } = await currentPosition();
        if (share.current !== current) return;
        const response = await submitJson<{ sessionId: string }>(api, {
          sessionId: current.sessionId, latitude: coords.latitude, longitude: coords.longitude,
        }, current.sessionId ? "PATCH" : "POST");
        if (share.current !== current) {
          if (current.stopped) void stopLocation(api, response.sessionId).catch(() => {});
          return;
        }
        retries = 0;
        setError("");
        current.sessionId = response.sessionId;
        try { sessionStorage.setItem(storageKey, "sharing"); } catch { /* Storage can be unavailable. */ }
        setLastSent(new Date().toLocaleTimeString("fr-MA", { timeZone: "Africa/Casablanca" }));
        setState("sharing");
        current.timer = setTimeout(send, driverLocationInterval);
      } catch (failure) {
        if (share.current !== current) return;
        if ((failure instanceof TemporaryGpsError || failure instanceof TypeError) && ++retries <= 6) {
          setError("GPS ou réseau indisponible. Nouvelle tentative dans 10 secondes.");
          current.timer = setTimeout(send, driverLocationInterval);
          return;
        }
        try { sessionStorage.removeItem(storageKey); } catch { /* Storage can be unavailable. */ }
        void stop().catch(() => {});
        setState("idle");
        setError(failure instanceof Error ? failure.message : "Localisation indisponible.");
      }
    }

    void send();
  }, [api, stop, storageKey]);

  useEffect(() => {
    const leave = () => {
      clearTimeout(share.current?.timer);
      share.current = null;
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        try { sessionStorage.removeItem(storageKey); } catch { /* Storage can be unavailable. */ }
        setState("idle");
      }
    };
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const resume = setTimeout(() => {
      try {
        const wasSharing = sessionStorage.getItem(storageKey) === "sharing";
        sessionStorage.removeItem(storageKey);
        if (navigation?.type === "reload" && wasSharing && !share.current) start();
      } catch { /* The user can start sharing from the button. */ }
    }, 0);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", restore);
    return () => {
      clearTimeout(resume);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", restore);
      leave();
    };
  }, [start, stop, storageKey]);

  return <div className="management-box account-form management-form">
    <strong>Position pendant la livraison</strong>
    <p>Le vendeur voit votre position. Le client voit une position approximative de son colis. En cas d’interruption, le dernier point reste visible 15 min au maximum. Arrêtez le partage pour le retirer.</p>
    {state === "sharing" && !error && <p role="status" className="management-success">Position partagée. Gardez cette page ouverte. Dernier envoi à {lastSent}.</p>}
    {error && <p role="alert" className="management-error">{error}</p>}
    {state === "idle" ? <button className="secondary-button" type="button" onClick={start}>Partager ma position</button>
      : <button className="secondary-button" type="button" onClick={() => {
        setState("idle");
        setError("");
        try { sessionStorage.removeItem(storageKey); } catch { /* Storage can be unavailable. */ }
        void stop().catch(() => setError("Le partage est arrêté sur cet appareil. La position expire automatiquement."));
      }}>{state === "starting" ? "Annuler l’activation GPS" : "Arrêter le partage"}</button>}
  </div>;
}
