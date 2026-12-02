import { describe, expect, it } from "vitest";
import { inspectHealth } from "../../services/health";

describe("infrastructure health", () => {
  it("reports readiness when all checks succeed", async () => {
    expect(await inspectHealth({ postgres: async () => 1 })).toEqual({
      healthy: true,
      services: { postgres: "up" },
    });
  });

  it("reports only service names and statuses on failure", async () => {
    const result = await inspectHealth({
      postgres: async () => 1,
      smtp: async () => { throw new Error("private connection details"); },
    });
    expect(result).toEqual({ healthy: false, services: { postgres: "up", smtp: "down" } });
  });
});
