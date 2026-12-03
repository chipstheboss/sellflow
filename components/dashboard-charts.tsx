"use client";

import { useState, type ReactNode } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Funnel, FunnelChart, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { DashboardData } from "@/services/dashboard";

const colors = ["green", "blue", "amber", "red", "purple", "cyan"].map((color) => `var(--chart-${color})`);
const axis = { fill: "var(--muted)", fontSize: 11 };
const tooltip = { backgroundColor: "var(--panel)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--ink)" };
const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const count = (value: number) => number.format(value);
const percent = (value: number | null) => value === null ? "Non applicable" : `${number.format(value)} %`;
const chartDate = (value: string) => `${value.slice(8, 10)}/${value.slice(5, 7)}`;
const shorten = (label: string) => label.length < 17 ? label : label.slice(0, 15) + "…";
const amountLabel = (value: unknown) => `${number.format(Number(value))} MAD`;

function Panel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section aria-label={title} className="min-w-0 rounded-2xl border border-edge bg-panel p-4 sm:p-5">
    <h2>{title}</h2>
    <p className="mt-1 text-sm text-muted">{description}</p>
    {children}
  </section>;
}

function Missing({ children }: { children: ReactNode }) {
  return <p className="my-6 rounded-xl bg-soft p-4 text-sm text-muted">{children}</p>;
}

function Trend({ data, revenue }: { data: DashboardData["daily"]; revenue?: boolean }) {
  const series = data.map((day) => ({ day: day.day, received: day.received, revenue: Number(day.revenue) }));
  return <div className="mt-5 h-60 min-w-0">
    <ResponsiveContainer>
      <LineChart data={series} accessibilityLayer margin={{ left: 4, top: 8, right: 12, bottom: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 4" />
        <XAxis dataKey="day" tick={axis} tickFormatter={chartDate} minTickGap={22} />
        <YAxis tick={axis} width={revenue ? 72 : 44} allowDecimals={Boolean(revenue)} />
        <Tooltip contentStyle={tooltip} itemStyle={{ color: "var(--ink)" }} formatter={revenue ? amountLabel : (value) => number.format(Number(value))} />
        <Line dataKey={revenue ? "revenue" : "received"} name={revenue ? "Chiffre d’affaires" : "Commandes"}
          stroke={revenue ? colors[1] : colors[0]} strokeWidth={3} dot={series.length < 3} isAnimationActive={false} type="monotone" />
      </LineChart>
    </ResponsiveContainer>
  </div>;
}

type PerformanceRow = DashboardData["storesPerformance"][number];
type View = "store" | "carrier" | "city" | "agent";
const series = {
  store: [{ dataKey: "received", name: "Reçues" }, { dataKey: "confirmed", name: "Confirmées" }, { dataKey: "delivered", name: "Livrées" }],
  carrier: [{ dataKey: "shipped", name: "Expédiées" }, { dataKey: "delivered", name: "Livrées" }, { dataKey: "failed", name: "Échecs" }, { dataKey: "returned", name: "Retours" }],
  city: [{ dataKey: "received", name: "Reçues" }, { dataKey: "delivered", name: "Livrées" }],
  agent: [{ dataKey: "received", name: "Affectées" }, { dataKey: "confirmed", name: "Confirmées" }, { dataKey: "noAnswer", name: "Sans réponse" }],
} as const;

function Performance({ rows, view }: { rows: PerformanceRow[]; view: View }) {
  if (!rows.length) return <Missing>Aucun résultat pour ce regroupement.</Missing>;
  const columns = series[view];
  return <>
    <div className="mt-5 h-64 min-w-0">
      <ResponsiveContainer>
        <BarChart data={rows.slice(0, 8)} layout="vertical" accessibilityLayer margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid horizontal={false} stroke="var(--grid)" strokeDasharray="3 4" />
          <XAxis type="number" tick={axis} allowDecimals={false} />
          <YAxis type="category" dataKey="name" tick={axis} tickFormatter={shorten} width={110} />
          <Tooltip contentStyle={tooltip} itemStyle={{ color: "var(--ink)" }} />
          <Legend />
          {columns.map((column, index) => <Bar key={column.dataKey} {...column} fill={colors[index]} radius={[0, 3, 3, 0]} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
    <details className="mt-3 rounded-xl border border-edge p-3">
      <summary className="cursor-pointer text-sm text-ink">Voir tous les résultats ({rows.length})</summary>
      <div className="finance-table mt-3" role="region" aria-label="Tableau comparatif" tabIndex={0}><table>
        <thead><tr><th>Nom</th>{columns.map(({ name }) => <th key={name}>{name}</th>)}
          {view !== "carrier" && <th>Taux de confirmation</th>}
          {view !== "agent" && <th>Taux de livraison</th>}
          {view === "carrier" && <><th>Part d’échecs</th><th>Part de retours</th></>}
        </tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}>
          <th scope="row">{row.name}</th>{columns.map(({ dataKey }) => <td key={dataKey}>{count(row[dataKey])}</td>)}
          {view !== "carrier" && <td>{percent(row.confirmationRate)}</td>}
          {view !== "agent" && <td>{percent(row.deliveryRate)}</td>}
          {view === "carrier" && <><td>{percent(row.failureRate)}</td><td>{percent(row.returnRate)}</td></>}
        </tr>)}</tbody>
      </table></div>
    </details>
  </>;
}

export function DashboardCharts({ data }: { data: DashboardData }) {
  const [visibleMoney, setVisibleMoney] = useState({ collected: true, paidOut: true });
  const { totals } = data;
  const stages = [
    { name: "Reçues", count: totals.received }, { name: "Confirmées", count: totals.confirmed },
    { name: "Expédiées", count: totals.shipped }, { name: "Livrées", count: totals.delivered },
  ];
  if (!totals.received) return <div className="rounded-2xl border border-dashed border-edge bg-panel p-8">
    <h2>Aucune commande sur cette période</h2>
    <p className="mt-2 text-muted">Choisissez une autre boutique ou une période plus large pour afficher les graphiques.</p>
  </div>;
  const payments = data.daily.map((day) => ({ day: day.day, collected: Number(day.collected), paidOut: Number(day.paidOut) }));
  return <div className="grid gap-4 xl:grid-cols-2">
    <Panel title="Évolution des commandes" description="Commandes reçues par jour.">
      <Trend data={data.daily} />
    </Panel>
    <Panel title="Évolution du chiffre d’affaires" description="COD attendu des commandes actuellement livrées, par jour de réception.">
      <Trend data={data.daily} revenue />
    </Panel>
    <Panel title="Statuts de confirmation" description="Répartition de toutes les commandes de la période.">
      <div className="mt-4 h-52">
        <ResponsiveContainer><PieChart accessibilityLayer>
          <Pie data={data.confirmations} dataKey="count" nameKey="name" innerRadius="55%" outerRadius="82%" isAnimationActive={false}>
            {data.confirmations.map((item, index) => <Cell key={item.name} fill={colors[index]} stroke="var(--panel)" />)}
          </Pie>
          <Tooltip contentStyle={tooltip} itemStyle={{ color: "var(--ink)" }} />
        </PieChart></ResponsiveContainer>
      </div>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm text-muted">
        {data.confirmations.map((item, index) => <li className="flex items-center gap-2" key={item.name}>
          <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: colors[index] }} />{item.name} · {count(item.count)}
        </li>)}
      </ul>
    </Panel>
    <Panel title="Statuts de livraison" description="État actuel de chaque commande, y compris avant expédition.">
      <div className="mt-5 h-60">
        <ResponsiveContainer><BarChart data={data.deliveries} accessibilityLayer>
          <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 4" />
          <XAxis tick={axis} dataKey="name" tickFormatter={shorten} />
          <YAxis tick={axis} width={42} allowDecimals={false} />
          <Tooltip contentStyle={tooltip} itemStyle={{ color: "var(--ink)" }} />
          <Bar name="Commandes" dataKey="count" fill={colors[1]} radius={[5, 5, 0, 0]} isAnimationActive={false} />
        </BarChart></ResponsiveContainer>
      </div>
    </Panel>
    <Panel title="Funnel de conversion" description="Chaque étape est rapportée à toutes les commandes reçues.">
      <div className="mt-3 h-52">
        <ResponsiveContainer><FunnelChart accessibilityLayer>
          <Tooltip contentStyle={tooltip} itemStyle={{ color: "var(--ink)" }} />
          <Funnel data={stages} dataKey="count" nameKey="name" isAnimationActive={false}>
            {stages.map((stage, index) => <Cell key={stage.name} fill={colors[index]} />)}
          </Funnel>
        </FunnelChart></ResponsiveContainer>
      </div>
      <ol className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        {stages.map((stage) => <li key={stage.name} className="rounded-lg bg-soft px-3 py-2">
          <span className="block text-muted">{stage.name}</span>
          <strong>{count(stage.count)}</strong> <span className="text-muted">· {percent(stage.count / totals.received * 100)}</span>
        </li>)}
      </ol>
    </Panel>
    <Panel title="Encaissements et reversements" description="Montants cumulés à ce jour, par jour de réception des commandes.">
      <div className="mt-3 flex flex-wrap gap-3 text-sm">
        {(["collected", "paidOut"] as const).map((key, index) => <label key={key} className="flex items-center gap-2">
          <input type="checkbox" style={{ accentColor: colors[index] }} checked={visibleMoney[key]}
            onChange={(event) => setVisibleMoney({ ...visibleMoney, [key]: event.target.checked })} />
          {key === "collected" ? "Encaissé" : "Reversé"}
        </label>)}
      </div>
      <div className="mt-3 h-56">
        <ResponsiveContainer><BarChart data={payments} accessibilityLayer>
          <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 4" />
          <XAxis tick={axis} dataKey="day" tickFormatter={chartDate} minTickGap={22} />
          <YAxis tick={axis} width={65} />
          <Tooltip formatter={amountLabel} contentStyle={tooltip} itemStyle={{ color: "var(--ink)" }} />
          <Bar dataKey="collected" name="Encaissé" hide={!visibleMoney.collected} fill={colors[0]} isAnimationActive={false} />
          <Bar dataKey="paidOut" name="Reversé" hide={!visibleMoney.paidOut} fill={colors[1]} isAnimationActive={false} />
        </BarChart></ResponsiveContainer>
      </div>
    </Panel>
    <Panel title="Performance des boutiques" description="Confirmation sur les reçues, livraison sur les expédiées de chaque boutique.">
      <Performance rows={data.storesPerformance} view="store" />
    </Panel>
    <Panel title="Performance des transporteurs" description="Livraisons, échecs et retours rapportés aux commandes expédiées par transporteur.">
      <Performance rows={data.carriers} view="carrier" />
    </Panel>
    <Panel title="Commandes par ville" description="Volumes regroupés par ville de livraison, avec les mêmes dénominateurs que les KPI.">
      <Performance rows={data.cities} view="city" />
    </Panel>
    <Panel title="Performance des agents" description="Confirmées et sans réponse parmi les commandes actuellement affectées à chaque agent.">
      <Performance rows={data.agents} view="agent" />
    </Panel>
  </div>;
}
