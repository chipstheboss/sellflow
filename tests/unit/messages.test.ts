import { expect, it } from "vitest";
import { eligibleMessage, resendKey } from "../../lib/messages";

it("rechecks delivery and confirmation before any retry or send", () => {
  expect(eligibleMessage("CONFIRMATION", "PENDING", "NOT_SHIPPED")).toBe(true);
  expect(eligibleMessage("CONFIRMATION", "CANCELLED", "NOT_SHIPPED")).toBe(false);
  expect(eligibleMessage("REMINDER", "TO_PROCESS", "NOT_SHIPPED")).toBe(false);
  expect(eligibleMessage("REMINDER", "PENDING", "NOT_SHIPPED")).toBe(true);
  expect(eligibleMessage("REMINDER", "NO_ANSWER", "NOT_SHIPPED")).toBe(false);
  expect(eligibleMessage("THANK_YOU", "CONFIRMED", "DELIVERED")).toBe(true);
  expect(eligibleMessage("THANK_YOU", "CONFIRMED", "RETURNED")).toBe(false);
});

it("uses a distinct and stable key for each manually retried journal entry", () => {
  expect(resendKey("entry-1")).toBe(resendKey("entry-1"));
  expect(resendKey("entry-1")).not.toBe(resendKey("entry-2"));
  expect(resendKey("entry-1")).not.toMatch(/^reminder:/);
});
