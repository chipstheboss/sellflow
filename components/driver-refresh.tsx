"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function DriverRefresh() {
    const router = useRouter();

    useEffect(() => {
        function refreshIfVisible() {
            if (document.visibilityState === "visible") router.refresh();

        }

        const timer = window.setInterval(refreshIfVisible, 30_000);
        document.addEventListener("visibilitychange", refreshIfVisible);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", refreshIfVisible);

        };
    }, [router]);

    return (
        <div>
            <p>Actualisation automatique toutes les 30 secondes lorsque la page est visible.</p>
            <button className="secondary-button" type="button" onClick={() => router.refresh()}>
                Actualiser les livraisons
                </button>
                </div>
    );
}