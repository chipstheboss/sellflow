import { describe, expect, it } from "vitest";
import { financialAmount, financialDate, operationDate, payoutReference } from "../../lib/finance";

describe("financial input", () => {
  it("normalizes exact MAD amounts and rejects invalid payments", () => {
    expect(financialAmount("100,20")).toBe("100.20");
    expect(financialAmount("000149")).toBe("149.00");
    for (const value of ["0", "-1", "0.001", "1e2", "1000000000000", 149]) {
      expect(() => financialAmount(value)).toThrow();
    }
  });

  it("uses the Paris calendar and rejects impossible or future dates", () => {
    expect(financialDate(operationDate("2026-03-29", "2026-03-29"))).toBe("2026-03-29");
    expect(() => operationDate("2026-02-30", "2026-03-29")).toThrow();
    expect(() => operationDate("2026-03-30", "2026-03-29")).toThrow();
  });

  it("normalizes references and rejects blank or malformed references", () => {
    expect(payoutReference("  REV-001  ")).toBe("REV-001");
    for (const value of ["   ", "a\nb", "a".repeat(121)]) expect(() => payoutReference(value)).toThrow();
  });
});
