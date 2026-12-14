import { expect, it } from "vitest";
import { safeNextPath } from "../../lib/auth/paths";

it("keeps allowed role and invitation callback paths", () => {
  expect(safeNextPath("/agent/demo-boutique-nour")).toBe("/agent/demo-boutique-nour");
  expect(safeNextPath("/invitation")).toBe("/invitation");
  expect(safeNextPath("/boutiques")).toBe("/boutiques");
  expect(safeNextPath("/boutiques/boutique-nour_123")).toBe("/boutiques/boutique-nour_123");
});

it("rejects external, ambiguous, and unsupported callback paths", () => {
  for (const path of ["//example.test", "/\\example.test", "https://example.test", "/api/auth/signout", "/%2Fexample.test"]) {
    expect(safeNextPath(path)).toBe("/accueil");
  }
});
