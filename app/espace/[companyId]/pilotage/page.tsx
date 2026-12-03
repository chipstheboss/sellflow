import Link from "next/link";
import { DashboardCharts } from "@/components/dashboard-charts";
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
  return <PrivateFrame title="Tableau de bord" wide>
    <nav className="management-actions text-sm" aria-label="Pilotage">
      <Link href={home}>Retour à l’espace</Link>
      <Link href={`${home}/commandes`}>Commandes</Link>
      <Link href={`${home}/finances`}>Finances</Link>
    </nav>
    <DashboardFilters key={JSON.stringify(scope)} path={path} stores={data.stores} scope={scope} />
    {error && <p className="management-error" role="alert">{error} Les indicateurs affichent les 30 derniers jours.</p>}
    <p className="text-sm text-muted">
      Commandes reçues du <time dateTime={scope.from}>{formatDay.format(new Date(scope.from))}</time> au{" "}
      <time dateTime={scope.to}>{formatDay.format(new Date(scope.to))}</time> · États actuels
    </p>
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
    <DashboardCharts data={data} />
  </PrivateFrame>;
}
