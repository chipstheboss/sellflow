import { Prisma } from "@prisma/client";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { dailySeries, dashboardWindow, percentage, precedingDashboardPeriod } from "@/lib/dashboard";
import { confirmationLabels, deliveryLabels, OrderInputError, parisDay } from "@/lib/orders/rules";
import { spreadsheetCsv } from "@/lib/orders/shipping";
import { identityDb } from "@/repositories/identity";

type Bucket = "total" | "previous" | "day" | "confirmation" | "delivery" | "store" | "carrier" | "city" | "agent" | "source";

const sourceLabels = { STOREFRONT: "Vitrine SellFlow", MANUAL: "Saisie manuelle", CSV: "Import CSV", SHOPIFY: "Shopify" };
type BucketRow = {
  bucket: Bucket; id: string; label: string; received: number; simulated: number; confirmed: number; cancelled: number;
  noAnswer: number; shipped: number; delivered: number; failed: number; returned: number;
  revenue: Prisma.Decimal; collected: Prisma.Decimal; paidOut: Prisma.Decimal; remaining: Prisma.Decimal;
};
const zero = new Prisma.Decimal(0);
const empty = {
  received: 0, simulated: 0, confirmed: 0, cancelled: 0, noAnswer: 0, shipped: 0, delivered: 0, failed: 0, returned: 0,
  revenue: zero, collected: zero, paidOut: zero, remaining: zero,
};

export function dashboard(actor: Actor, companyId: string, filters: Record<string, string | undefined>) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    let window;
    try { window = dashboardWindow(filters); }
    catch (error) {
      if (error instanceof OrderInputError) throw new AccessError(400, error.message);
      throw error;
    }
    const { start, end, ...scope } = window;
    const previous = precedingDashboardPeriod(scope.from, scope.to);
    const comparisonStart = previous ? parisDay(previous.from) : start;
    const storeFilter = scope.store ? Prisma.sql`AND o."storeId" = ${scope.store}` : Prisma.empty;
    const rows = await tx.$queryRaw<BucketRow[]>`
      SELECT group_key.bucket, group_key.id, group_key.label,
        count(*)::int AS received,
        count(*) FILTER (WHERE starts_with(o.reference, 'SIM-BI-'))::int AS simulated,
        count(*) FILTER (WHERE o."confirmationStatus" = 'CONFIRMED')::int AS confirmed,
        count(*) FILTER (WHERE o."confirmationStatus" = 'CANCELLED')::int AS cancelled,
        count(*) FILTER (WHERE o."confirmationStatus" = 'NO_ANSWER')::int AS "noAnswer",
        count(*) FILTER (WHERE o."deliveryStatus" <> 'NOT_SHIPPED')::int AS shipped,
        count(*) FILTER (WHERE o."deliveryStatus" = 'DELIVERED')::int AS delivered,
        count(*) FILTER (WHERE o."deliveryStatus" = 'FAILED')::int AS failed,
        count(*) FILTER (WHERE o."deliveryStatus" = 'RETURNED')::int AS returned,
        coalesce(sum(o."codAmount") FILTER (WHERE o."deliveryStatus" = 'DELIVERED'), 0) AS revenue,
        coalesce(sum(o."collectedAmount"), 0) AS collected,
        coalesce(sum(o."paidOutAmount"), 0) AS "paidOut",
        sum(coalesce(o."collectedAmount", 0) - o."paidOutAmount") AS remaining
      FROM public."Order" o
      JOIN public."Store" s ON s."companyId" = o."companyId" AND s.id = o."storeId"
      LEFT JOIN public."Shipment" sh ON sh."companyId" = o."companyId" AND sh."orderId" = o.id
      LEFT JOIN public."Carrier" c ON c."companyId" = sh."companyId" AND c.id = sh."carrierId"
      CROSS JOIN LATERAL (VALUES
        ('total', '', ''),
        ('previous', '', ''),
        ('day', to_char(o."createdAt" AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD'), ''),
        ('confirmation', o."confirmationStatus"::text, ''),
        ('delivery', o."deliveryStatus"::text, ''),
        ('store', s.id, s.name),
        ('carrier', c.id, c.name || ' · ' || s.name),
        ('city', lower(btrim(o."shippingCity")), initcap(lower(btrim(o."shippingCity")))),
        ('agent', o."assignedToMembershipId", ''),
        ('source', o.source::text, '')
      ) AS group_key(bucket, id, label)
      WHERE o."companyId" = ${companyId} AND o."createdAt" >= ${comparisonStart} AND o."createdAt" < ${end}
        AND group_key.id IS NOT NULL
        AND (o."createdAt" < ${start}) = (group_key.bucket = 'previous')
        ${storeFilter}
      GROUP BY group_key.bucket, group_key.id, group_key.label`;

    const productRows = await tx.$queryRaw<{
      id: string; name: string; store: string; ordered: bigint; delivered: bigint; deliveredValue: Prisma.Decimal;
    }[]>`
      SELECT s.id || ':' || lower(btrim(i.label)) AS id, min(btrim(i.label)) AS name, s.name AS store,
        sum(i.quantity) AS ordered,
        coalesce(sum(i.quantity) FILTER (WHERE o."deliveryStatus" = 'DELIVERED'), 0) AS delivered,
        coalesce(sum(i.quantity * i."unitPrice") FILTER (WHERE o."deliveryStatus" = 'DELIVERED'), 0) AS "deliveredValue"
      FROM public."Order" o
      JOIN public."OrderItem" i ON i."companyId" = o."companyId" AND i."orderId" = o.id
      JOIN public."Store" s ON s."companyId" = o."companyId" AND s.id = o."storeId"
      WHERE o."companyId" = ${companyId} AND o."createdAt" >= ${start} AND o."createdAt" < ${end}
        ${storeFilter}
      GROUP BY s.id, s.name, lower(btrim(i.label))
      ORDER BY ordered DESC, name, id LIMIT 10`;

    const stores = await tx.store.findMany({ where: { companyId }, select: { id: true, name: true }, orderBy: { name: "asc" } });
    const team = rows.some((row) => row.bucket === "agent") ? await identityDb().$queryRaw<{ id: string; name: string | null; email: string | null }[]>`
      SELECT id, name, email FROM public.sellflow_list_team(${actor.id}, ${companyId})` : [];
    const memberNames = new Map(team.map((member) => [member.id, member.name || member.email || "Agent"]));
    const total = rows.find((row) => row.bucket === "total") ?? empty;
    const earlier = rows.find((row) => row.bucket === "previous") ?? empty;
    const breakdown = (bucket: Bucket, labels: Record<string, string>) => Object.entries(labels).map(([key, name]) => ({
      name, count: rows.find((row) => row.bucket === bucket && row.id === key)?.received ?? 0,
    }));
    const groups = (bucket: "store" | "carrier" | "city" | "agent") =>
      rows.filter((row) => row.bucket === bucket).map((row) => ({
        id: row.id, name: bucket === "agent" ? memberNames.get(row.id) ?? "Agent indisponible" : row.label,
        received: row.received, confirmed: row.confirmed, shipped: row.shipped, delivered: row.delivered,
        failed: row.failed, returned: row.returned, noAnswer: row.noAnswer,
        confirmationRate: percentage(row.confirmed, row.received), deliveryRate: percentage(row.delivered, row.shipped),
        failureRate: percentage(row.failed, row.shipped), returnRate: percentage(row.returned, row.shipped),
      })).sort((a, b) => (bucket === "carrier" ? b.shipped - a.shipped : b.received - a.received)
        || a.name.localeCompare(b.name, "fr") || a.id.localeCompare(b.id));
    const observed = rows.filter((row) => row.bucket === "day").sort((a, b) => a.id.localeCompare(b.id)).map((row) => ({
      day: row.id, received: row.received, revenue: row.revenue.toFixed(2), collected: row.collected.toFixed(2), paidOut: row.paidOut.toFixed(2),
    }));
    return {
      scope, stores,
      totals: {
        received: total.received, simulated: total.simulated, confirmed: total.confirmed, cancelled: total.cancelled, noAnswer: total.noAnswer,
        shipped: total.shipped, delivered: total.delivered, confirmationRate: percentage(total.confirmed, total.received),
        deliveryRate: percentage(total.delivered, total.shipped), revenue: total.revenue.toFixed(2),
        collected: total.collected.toFixed(2), paidOut: total.paidOut.toFixed(2), remaining: total.remaining.toFixed(2),
      },
      daily: dailySeries(scope.from, scope.to, observed, (day) => ({ day, received: 0, revenue: "0.00", collected: "0.00", paidOut: "0.00" })),
      comparison: previous && { ...previous, received: earlier.received, simulated: earlier.simulated, revenue: earlier.revenue.toFixed(2) },
      sources: breakdown("source", sourceLabels).filter((source) => source.count > 0),
      products: productRows.map((row) => ({
        ...row, ordered: Number(row.ordered), delivered: Number(row.delivered), deliveredValue: row.deliveredValue.toFixed(2),
      })),
      confirmations: breakdown("confirmation", confirmationLabels), deliveries: breakdown("delivery", deliveryLabels),
      storesPerformance: groups("store"), carriers: groups("carrier"), cities: groups("city"), agents: groups("agent"),
    };
  });
}

export type DashboardData = Awaited<ReturnType<typeof dashboard>>;

export function dashboardCsv(data: DashboardData) {
  const csv = spreadsheetCsv(["Jour de réception", "Commandes reçues", "CA livré (MAD)", "Encaissé (MAD)", "Reversé (MAD)"],
    data.daily.map(({ day, received, revenue, collected, paidOut }) => [day, String(received), revenue, collected, paidOut]));
  return new Response(csv, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="sellflow-reporting-${data.scope.from}-${data.scope.to}.csv"`,
  } });
}
