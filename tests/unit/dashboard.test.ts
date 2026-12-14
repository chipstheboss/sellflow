import { describe, expect, it } from "vitest";
import { dailySeries, dashboardMetrics, dashboardWindow, drilldown, percentage, precedingDashboardPeriod } from "../../lib/dashboard";

describe("dashboard cohort", () => {
  it("anchors presets to Paris and includes the whole last calendar day", () => {
    const now = new Date("2026-01-01T23:15:00Z");
    expect(dashboardWindow({}, now)).toMatchObject({ from: "2025-12-04", to: "2026-01-02", period: "month" });
    expect(dashboardWindow({ period: "week" }, now)).toMatchObject({ from: "2025-12-27", to: "2026-01-02" });
    const today = dashboardWindow({ period: "today" }, now);
    expect(today.start.toISOString()).toBe("2026-01-01T23:00:00.000Z");
    expect(today.end.toISOString()).toBe("2026-01-02T23:00:00.000Z");
  });

  it("uses 23-hour and 25-hour days at DST transitions", () => {
    for (const [day, hours] of [["2026-03-29", 23], ["2026-10-25", 25]] as const) {
      const result = dashboardWindow({ period: "custom", from: day, to: day });
      expect((+result.end - +result.start) / 3600000).toBe(hours);
    }
    expect(() => dashboardWindow({ period: "custom", from: "2026-02-30", to: "2026-03-01" })).toThrow();
    expect(() => dashboardWindow({ period: "custom", from: "2026-02-20", to: "2026-02-19" })).toThrow();
  });

  it("compares an equal number of calendar days immediately before the selection", () => {
    expect(precedingDashboardPeriod("2026-01-01", "2026-01-02")).toEqual({ from: "2025-12-30", to: "2025-12-31" });
    expect(precedingDashboardPeriod("2026-10-25", "2026-10-25")).toEqual({ from: "2026-10-24", to: "2026-10-24" });
    expect(precedingDashboardPeriod("0001-01-01", "0001-01-01")).toBeNull();
  });

  it("distinguishes a null denominator from a zero rate and fills missing calendar days", () => {
    expect(percentage(0, 0)).toBeNull();
    expect(percentage(0, 2)).toBe(0);
    expect(percentage(1, 3)).toBeCloseTo(33.3333);
    const day = { day: "2026-01-02", count: 1 };
    expect(dailySeries("2026-01-01", "2026-01-03", [day], (date) => ({ day: date, count: 0 }))).toEqual([
      { day: "2026-01-01", count: 0 }, day, { day: "2026-01-03", count: 0 },
    ]);
  });

  it("retains the same period and shop in every drilldown", () => {
    for (const metric of dashboardMetrics) {
      const href = drilldown("/espace/sample", { from: "2026-01-01", to: "2026-01-02", store: "shop" }, metric);
      const url = new URL(href, "https://sellflow.test");
      expect(Object.fromEntries(url.searchParams)).toEqual({ from: "2026-01-01", to: "2026-01-02", store: "shop", ...metric.filters });
      expect(url.pathname).toBe(`/espace/sample/${metric.group === "Finances" ? "finances" : "commandes"}`);
    }
  });
});
