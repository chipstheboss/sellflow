"use client";

import { LoaderCircle, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { dashboardPeriods } from "@/lib/dashboard";

export function DashboardFilters({ path, scope, stores }: {
  path: string; scope: { period: string; from: string; to: string; today: string; store: string };
  stores: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [period, setPeriod] = useState(scope.period);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const query = new URLSearchParams({ period });
    const store = String(form.get("store") ?? "");
    if (store) query.set("store", store);
    if (period === "custom") {
      query.set("from", String(form.get("from") ?? ""));
      query.set("to", String(form.get("to") ?? ""));
    }
    startTransition(() => router.push(`${path}?${query}`, { scroll: false }));
  }

  return <form className="grid items-end gap-3 rounded-2xl border border-edge bg-panel p-4 sm:grid-cols-2 lg:flex lg:flex-wrap"
    onSubmit={submit} aria-label="Filtres du tableau de bord" aria-busy={pending}>
    <label className="grid gap-1 text-sm text-muted">Boutique
      <select name="store" defaultValue={scope.store} className="rounded-lg border border-edge bg-canvas p-2 text-ink">
        <option value="">Toutes les boutiques</option>
        {stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
      </select>
    </label>
    <label className="grid gap-1 text-sm text-muted">Période
      <select name="period" value={period} onChange={(event) => setPeriod(event.target.value)}
        className="rounded-lg border border-edge bg-canvas p-2 text-ink">
        {Object.entries(dashboardPeriods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {period === "custom" && <>
      <label className="grid gap-1 text-sm text-muted">Du
        <input type="date" name="from" defaultValue={scope.from} max={scope.today} required className="rounded-lg border border-edge bg-canvas p-2 text-ink" />
      </label>
      <label className="grid gap-1 text-sm text-muted">Au
        <input type="date" name="to" defaultValue={scope.to} max={scope.today} required className="rounded-lg border border-edge bg-canvas p-2 text-ink" />
      </label>
    </>}
    <button className="primary-button w-full sm:col-span-2 sm:w-fit" type="submit" disabled={pending}>
      {pending ? <LoaderCircle className="motion-safe:animate-spin" size={17} aria-hidden="true" />
        : <SlidersHorizontal size={17} aria-hidden="true" />}
      {pending ? "Actualisation…" : "Appliquer les filtres"}
    </button>
    {pending && <span className="sr-only" role="status">Chargement des indicateurs</span>}
  </form>;
}
