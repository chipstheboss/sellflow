"use client";

import { BellRing, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function DriverRefresh({ pending, scope }: { pending: string[]; scope: string }) {
  const router = useRouter();
  const [seen, setSeen] = useState<string[] | null>(null);
  const key = "sellflow:driver-seen:" + scope;
  useEffect(() => {
    const restore = window.setTimeout(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(key) ?? "[]");
        setSeen(Array.isArray(saved) ? saved : []);
      } catch { setSeen([]); }
    }, 0);
    function refreshIfVisible() {
      if (document.visibilityState === "visible") router.refresh();
    }
    const timer = window.setInterval(refreshIfVisible, 30_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearTimeout(restore);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [router, key]);
  const unread = seen ? pending.filter(id => !seen.includes(id)) : [];
  return <>
    <div className="management-actions management-between">
      <button className="secondary-button" type="button" onClick={() => router.refresh()}>
        <RefreshCw size={16} aria-hidden /> Actualiser les livraisons
      </button>
      <span className="text-sm text-muted">Actualisation toutes les 30 s lorsque la page est visible</span>
    </div>
    {unread.length > 0 && <div className="driver-alert" role="status">
      <BellRing size={20} aria-hidden />
      <a href={"#parcel-" + unread[0]}>{unread.length === 1 ? "Un colis vous a été affecté" : unread.length + " colis vous ont été affectés"}</a>
      <button className="secondary-button" type="button" onClick={() => {
        setSeen(pending);
        try { sessionStorage.setItem(key, JSON.stringify(pending)); } catch { /* Session courante uniquement. */ }
      }}>Vu</button>
    </div>}
  </>;
}
