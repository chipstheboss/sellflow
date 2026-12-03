"use client";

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

  return <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-700/70 bg-slate-900/70 p-4"
    onSubmit={submit} aria-label="Filtres du tableau de bord" aria-busy={pending}>
    <label className="grid gap-1 text-sm text-slate-300">Boutique
      <select name="store" defaultValue={scope.store} className="rounded-lg border border-slate-600 bg-slate-950 p-2 text-slate-100">
        <option value="">Toutes les boutiques</option>
        {stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
      </select>
    </label>
    <label className="grid gap-1 text-sm text-slate-300">Période
      <select name="period" value={period} onChange={(event) => setPeriod(event.target.value)}
        className="rounded-lg border border-slate-600 bg-slate-950 p-2 text-slate-100">
        {Object.entries(dashboardPeriods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {period === "custom" && <>
      <label className="grid gap-1 text-sm text-slate-300">Du
        <input type="date" name="from" defaultValue={scope.from} max={scope.today} required className="rounded-lg border border-slate-600 bg-slate-950 p-2 text-white" />
      </label>
      <label className="grid gap-1 text-sm text-slate-300">Au
        <input type="date" name="to" defaultValue={scope.to} max={scope.today} required className="rounded-lg border border-slate-600 bg-slate-950 p-2 text-white" />
      </label>
    </>}
    <button className="primary-button" disabled={pending}>{pending ? "Actualisation…" : "Appliquer les filtres"}</button>
    {pending && <span className="sr-only" role="status">Chargement des indicateurs</span>}
  </form>;
}
