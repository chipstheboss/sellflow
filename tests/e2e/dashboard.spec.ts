import { expect, test } from "@playwright/test";
import { dashboardMetrics } from "../../lib/dashboard";

const encoded = process.env.SELLFLOW_DASHBOARD_TEST_FIXTURES;
const fixture = encoded ? JSON.parse(encoded) as {
  run: string; companyId: string; sessions: Record<string, string>;
} : null;

test("dashboard totals, charts and all KPI links use a single PostgreSQL cohort", async ({ browser, request, baseURL }) => {
  test.skip(!fixture || !baseURL, "Requires disposable dashboard fixtures.");
  if (!fixture || !baseURL) return;
  test.setTimeout(60000);
  const { run, companyId, sessions } = fixture;
  const origin = new URL(baseURL).origin;
  const cookie = new URL(baseURL).protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
  const role = (name: string) => ({ Cookie: `${cookie}=${sessions[name]}` });
  const merchant = role("merchant");
  const root = `/api/companies/${companyId}`;
  const scope = "period=custom&from=2026-01-01&to=2026-01-02";
  const base = `/espace/${companyId}`;
  const api = `${root}/dashboard`;
  for (const [name, code] of [["agent", 404], ["other", 404], ["admin", 403]] as const) {
    expect((await request.get(`${api}?${scope}`, { headers: role(name) })).status()).toBe(code);
  }
  expect((await request.get(api)).status()).toBe(401);
  expect((await request.get(`${api}?period=custom&from=2026-02-30&to=2026-03-01`, { headers: merchant })).status()).toBe(400);

  const response = await request.get(`${api}?${scope}`, { headers: merchant });
  expect(response.status()).toBe(200);
  const data = await response.json();
  expect(data.totals).toMatchObject({
    received: 6, confirmed: 3, cancelled: 1, noAnswer: 1, shipped: 3, delivered: 1,
    confirmationRate: 50, revenue: "249.00", collected: "249.00", paidOut: "100.00", remaining: "149.00",
  });
  expect(data.totals.deliveryRate).toBeCloseTo(100 / 3);
  expect(data.comparison).toMatchObject({ from: "2025-12-30", to: "2025-12-31", received: 1, revenue: "999.00" });
  expect(data.sources).toEqual([{ name: "Saisie manuelle", count: 6 }]);
  expect(data.products).toMatchObject([
    { name: "Article fictif", ordered: 4, delivered: 1, deliveredValue: "249.00" },
    { name: "Article fictif", ordered: 2, delivered: 0, deliveredValue: "0.00" },
  ]);
  const exportUrl = `${api}?${scope}&format=csv&store=${run}-store`;
  expect((await request.get(exportUrl, { headers: role("agent") })).status()).toBe(404);
  const report = await request.get(exportUrl, { headers: merchant });
  expect(report.headers()["content-type"]).toContain("text/csv");
  expect(report.headers()["content-disposition"]).toContain("sellflow-reporting-2026-01-01-2026-01-02.csv");
  expect(await report.text()).toContain('"2026-01-01";"2";"249.00";"249.00";"100.00"');
  expect(await report.text()).toContain('"2026-01-02";"2";"0.00";"0.00";"0.00"');
  expect(data.daily).toEqual([
    { day: "2026-01-01", received: 2, revenue: "249.00", collected: "249.00", paidOut: "100.00" },
    { day: "2026-01-02", received: 4, revenue: "0.00", collected: "0.00", paidOut: "0.00" },
  ]);
  expect(data.storesPerformance.map(({ received }: { received: number }) => received)).toEqual([4, 2]);
  expect(data.carriers).toMatchObject([{ shipped: 2, delivered: 1, deliveryRate: 50 }, { shipped: 1, returned: 1, returnRate: 100 }]);
  expect(data.cities).toMatchObject([{ name: "Casablanca", received: 4 }, { name: "Rabat", received: 2 }]);
  expect(data.agents).toMatchObject([{ id: `${run}-m-agent`, received: 3, confirmed: 1, noAnswer: 1 }]);
  const empty = await (await request.get(`${api}?period=custom&from=2026-01-04&to=2026-01-04`, { headers: merchant })).json();
  expect(empty.totals).toMatchObject({ received: 0, confirmationRate: null, deliveryRate: null });

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.addCookies([{ name: cookie, value: sessions.merchant, url: origin }]);
    const page = await context.newPage();
    await page.goto(`${origin}${base}/pilotage?${scope}`);
    await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible();
    const comparison = page.getByRole("region", { name: "Comparaison des périodes", exact: true });
    await expect(comparison.getByText("Évolution de +500 %")).toBeVisible();
    await comparison.getByRole("combobox", { name: "Indicateur comparé" }).selectOption("revenue");
    await expect(comparison.getByText("Évolution de -75,08 %")).toBeVisible();
    await expect(page.getByRole("region", { name: "Sources des commandes" }).getByText("Saisie manuelle · 6")).toBeVisible();
    const products = page.getByRole("region", { name: "Produits les plus commandés" });
    await expect(products.locator("svg.recharts-surface").first()).toBeVisible();
    await products.getByText("Détail du classement (2)").click();
    await expect(products.getByRole("row").filter({ hasText: "249 MAD" })).toBeVisible();
    for (const heading of ["Évolution des commandes", "Évolution du chiffre d’affaires", "Statuts de confirmation", "Statuts de livraison",
      "Funnel de conversion", "Encaissements et reversements", "Performance des boutiques", "Performance des transporteurs",
      "Commandes par ville", "Performance des agents"]) {
      await expect(page.getByRole("region", { name: heading, exact: true }).locator("svg.recharts-surface").first()).toBeVisible();
    }
    const payments = page.getByRole("region", { name: "Encaissements et reversements" });
    await payments.getByRole("checkbox", { name: "Reversé" }).uncheck();
    await expect(payments.getByRole("checkbox", { name: "Reversé" })).not.toBeChecked();
    const denominators = { confirmationRate: 6, deliveryRate: 3 };

    for (const metric of dashboardMetrics) {
      const card = page.getByRole("region", { name: `Indicateurs · ${metric.group}` }).getByRole("link", { name: new RegExp(`^${metric.label} `) });
      const href = await card.getAttribute("href");
      const target = new URL(href!, origin);
      const endpoint = target.pathname.endsWith("/finances") ? "/finance" : "/orders";
      const list = await request.get(`${root}${endpoint}${target.search}`, { headers: merchant });
      expect(list.status()).toBe(200);
      const result = await list.json();
      if (metric.group === "Finances") {
        const sumKey = metric.key === "revenue" ? "expected" : metric.key;
        expect(result.totals[sumKey]).toBe(data.totals[metric.key]);
      } else {
        const total = "note" in metric ? denominators[metric.key] : data.totals[metric.key];
        expect(result.total).toBe(total);
        expect(result.orders.map((order: { reference: string }) => order.reference)).not.toContain("BI-OLD");
      }
    }
    await page.getByRole("region", { name: "Indicateurs · Livraison" }).getByRole("link", { name: /^Livrées / }).click();
    await expect(page.getByRole("heading", { name: "Commandes COD" })).toBeVisible();
    await expect(page.getByRole("link", { name: "BI-A", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "BI-OLD", exact: true })).toHaveCount(0);

    await page.goto(`${origin}${base}/pilotage?${scope}`);
    await page.getByRole("combobox", { name: "Boutique", exact: true }).selectOption(`${run}-store`);
    await page.getByRole("button", { name: "Appliquer les filtres" }).click();
    await expect(page.getByRole("region", { name: "Indicateurs · Commandes" }).getByRole("link", { name: "Commandes reçues 4" })).toBeVisible();
    await page.getByRole("combobox", { name: "Période", exact: true }).selectOption("custom");
    await page.getByLabel("Du", { exact: true }).fill("2026-01-04");
    await page.getByLabel("Au", { exact: true }).fill("2026-01-04");
    await page.getByRole("button", { name: "Appliquer les filtres" }).click();
    await expect(page.getByRole("heading", { name: "Aucune commande sur cette période" })).toBeVisible();
    await expect(page.getByText("Non applicable", { exact: true })).toHaveCount(2);
  } finally { await context.close(); }
});
