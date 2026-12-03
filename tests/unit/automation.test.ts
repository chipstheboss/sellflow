import { expect, it } from "vitest";
import { retryDelay, rules, willExecute } from "../../lib/automation/config";

it("uses the documented default milestone delays and disables delivery thanks by default", () => {
  expect(rules.find(({ key }) => key === "reminder")?.delayMinutes).toBe(1440);
  expect(rules.find(({ key }) => key === "assignment")?.delayMinutes).toBe(2880);
  expect(rules.find(({ key }) => key === "thanks")?.active).toBe(false);
});

it("rechecks the event against current order state", () => {
  expect(willExecute("NO_ANSWER", "PENDING", "NOT_SHIPPED", false, "SEND_REMINDER")).toBe(true);
  expect(willExecute("NO_ANSWER", "CONFIRMED", "NOT_SHIPPED", false, "ASSIGN_AGENT")).toBe(false);
  expect(willExecute("ORDER_CONFIRMED", "CONFIRMED", "SHIPPED", true, "MARK_READY_TO_SHIP")).toBe(false);
  expect(willExecute("ORDER_DELIVERED", "CONFIRMED", "DELIVERED", true, "SEND_THANK_YOU")).toBe(true);
});

it("bounds exponential retry delays", () => {
  expect([1, 2, 5, 12].map(retryDelay)).toEqual([2000, 4000, 32000, 60000]);
});
