"use client";

import { useEffect, useRef, useState } from "react";
import type { CircleMarker, Map } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LiveLocation } from "@/lib/orders/location";

const mapTime = new Intl.DateTimeFormat("fr-MA", { dateStyle: "short", timeStyle: "medium", timeZone: "Africa/Casablanca" });

export function DeliveryMap({ location, approximate = false }: { location: LiveLocation | null; approximate?: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const marker = useRef<CircleMarker | null>(null);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const [ready, setReady] = useState(false);
  const { latitude, longitude, observedAt, stale } = location ?? {};

  useEffect(() => {
    let disposed = false;
    void import("leaflet").then((leaflet) => {
      if (disposed || !container.current) return;
      const instance = leaflet.map(container.current, { attributionControl: true, scrollWheelZoom: false });
      map.current = instance;
      const tiles = leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, noWrap: true, referrerPolicy: "origin",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      });
      tiles.on("tileerror", () => setTilesUnavailable(true));
      tiles.on("load", () => {
        if (container.current?.querySelector(".leaflet-tile-loaded")) setTilesUnavailable(false);
      });
      tiles.addTo(instance);
      marker.current = leaflet.circleMarker([0, 0], {
        radius: 8, color: "#ffffff", weight: 2, fillColor: "#076b53", fillOpacity: 1,
      });
      setReady(true);
    }).catch(() => { if (!disposed) setTilesUnavailable(true); });
    return () => {
      disposed = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    const point = marker.current;
    if (!ready || !instance || !point) return;
    if (latitude === undefined || longitude === undefined) {
      if (instance.hasLayer(point)) point.remove();
      instance.setView([31.8, -7.1], 5, { animate: false });
      return;
    }
    const position: [number, number] = [latitude, longitude];
    point.setStyle({ fillColor: stale ? "#946116" : "#076b53" });
    point.setLatLng(position);
    if (!instance.hasLayer(point)) {
      instance.setView(position, approximate ? 14 : 15);
      point.addTo(instance);
    } else instance.panTo(position, { animate: false });
  }, [ready, latitude, longitude, approximate, stale]);

  return <figure className="grid gap-2">
    <div ref={container} className="relative isolate h-64 w-full rounded-xl border border-edge bg-soft sm:h-80"
      role="region" aria-label={approximate ? "Carte de la position approximative du colis" : "Carte de la position du livreur"} />
    <figcaption className="text-sm">
      {location && observedAt ? <>
      {stale ? <strong>Dernière position connue · GPS en pause</strong> : <span className="location-live">Partage actif</span>}{" "}
      {approximate ? "Position approximative du colis" : "Dernière position du livreur"} · <time dateTime={observedAt}>{mapTime.format(new Date(observedAt))}</time>
      {tilesUnavailable && <span> · Fond de carte indisponible. Position {location.latitude.toFixed(approximate ? 3 : 5)}, {location.longitude.toFixed(approximate ? 3 : 5)}.</span>}
      </> : "Partage inactif ou position expirée. Le repère apparaîtra au prochain relevé."}
    </figcaption>
  </figure>;
}
