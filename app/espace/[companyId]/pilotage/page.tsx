import Link from "next/link";
import { ArrowLeft, ArrowUpRight, BarChart3, Download, ListOrdered, Wallet } from "lucide-react";
import { DashboardAnalysis, DashboardCharts } from "@/components/dashboard-charts";
import { DashboardFilters } from "@/components/dashboard-filters";
import { PrivateFrame } from "@/components/private-frame";
import { AccessError, privatePage, rolePath } from "@/lib/auth/access";
import { dashboardMetrics, drilldown } from "@/lib/dashboard";
import { dashboard } from "@/services/dashboard";

export const dynamic = "force-dynamic";
const formatNumber = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const formatDay = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" });

function money(value: string) {
  const [whole, decimals] = value.split(".");
  return `${formatNumber.format(BigInt(whole))},${decimals} MAD`;
}

export default async function Page(
  props: {
    params: Promise<{ companyId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;

  const {
    companyId
  } = params;

  const home = rolePath(companyId, "MERCHANT");
  const path = `${home}/pilotage`;
  const filters = Object.fromEntries(Object.entries(searchParams).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const { data, error } = await privatePage(path, async (actor) => {
    try { return { data: await dashboard(actor, companyId, filters), error: null }; }
    catch (error) {
      if (!(error instanceof AccessError) || error.status !== 400) throw error;
      return { data: await dashboard(actor, companyId, { store: filters.store }), error: error.message };
    }
  });
  const { scope, totals } = data;
  const selectedRange = new URLSearchParams({ from: scope.from, to: scope.to });
  if (scope.store) selectedRange.set("store", scope.store);
  const csvQuery = new URLSearchParams(selectedRange);
  csvQuery.set("period", "custom");
  csvQuery.set("format", "csv");
  selectedRange.set("q", "SIM-BI-");
  return <PrivateFrame title="Tableau de bord" wide>
    <nav className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm" aria-label="Pilotage">
      <div className="flex min-w-0 flex-wrap items-center gap-1">
        <Link className="quiet-button" href={home}><ArrowLeft size={16} aria-hidden="true" /> Retour à l’espace</Link>
        <Link className="quiet-button" href={`${home}/commandes`}><ListOrdered size={16} aria-hidden="true" /> Commandes</Link>
        <Link className="quiet-button" href={`${home}/finances`}><Wallet size={16} aria-hidden="true" /> Finances</Link>
        <a className="quiet-button" href="#analyse-bi"><BarChart3 size={16} aria-hidden="true" /> Analyse BI</a>
      </div>
      <a className="secondary-button w-full sm:w-fit" href={`/api/companies/${encodeURIComponent(companyId)}/dashboard?${csvQuery}`}>
        <Download size={17} aria-hidden="true" /> Exporter le rapport CSV
      </a>
    </nav>
    <DashboardFilters key={JSON.stringify(scope)} path={path} stores={data.stores} scope={scope} />
    {error && <p className="management-error" role="alert">{error} Les indicateurs affichent les 30 derniers jours.</p>}
    <p className="text-sm text-muted">
      Commandes reçues du <time dateTime={scope.from}>{formatDay.format(new Date(scope.from))}</time> au{" "}
      <time dateTime={scope.to}>{formatDay.format(new Date(scope.to))}</time> · États actuels
    </p>
    {(totals.simulated > 0 || Boolean(data.comparison?.simulated)) && <aside className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-edge bg-soft p-3 text-sm" aria-label="Données de simulation">
      <strong>Simulation BI</strong>
      {totals.simulated > 0 && <>
        <span>{formatNumber.format(totals.simulated)} commandes fictives sont incluses dans la période sélectionnée.</span>
        <Link className="secondary-button" href={`${home}/commandes?${selectedRange}`}>
          Voir les commandes simulées <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </>}
      {Boolean(data.comparison?.simulated) && <span>La période précédente contient aussi des commandes fictives.</span>}
    </aside>}
    {(["Commandes", "Livraison", "Finances"] as const).map((group) =>
      <section key={group} aria-label={`Indicateurs · ${group}`} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {dashboardMetrics.filter((metric) => metric.group === group).map((metric) => {
          const raw = totals[metric.key];
          const value = raw === null ? "Non applicable" : typeof raw === "string" ? money(raw)
            : formatNumber.format(raw) + ("note" in metric ? " %" : "");
          return <Link key={metric.key} href={drilldown(home, scope, metric)} prefetch={false}
            className="group flex min-w-0 flex-col gap-2 rounded-2xl border border-edge bg-panel p-3 !no-underline
              hover:border-accent hover:bg-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent sm:p-5">
            <span className="flex items-start justify-between gap-1 text-sm font-medium text-muted">
              {metric.label}<span aria-hidden className="text-accent">↗</span>
            </span>
            <strong className="break-words text-xl tabular-nums text-ink md:text-3xl">{value}</strong>
            {"note" in metric && <span className="text-xs text-muted">{metric.note}</span>}
          </Link>;
        })}
      </section>
    )}
    <DashboardAnalysis data={data} />
    <DashboardCharts data={data} />
  </PrivateFrame>;
}
