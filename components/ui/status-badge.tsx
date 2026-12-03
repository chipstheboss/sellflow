import type { ReactNode } from "react";

const tones: Record<string, string> = {
  ACTIVE: "positive", CONFIRMED: "positive", DELIVERED: "positive", PAID_OUT: "positive", SENT: "positive", ACCEPTED: "positive", COMPLETED: "positive",
  SHIPPED: "info", IN_TRANSIT: "info", COLLECTED: "info",
  PENDING: "warning", PARTIALLY_PAID_OUT: "warning", UNCERTAIN: "warning", NO_ANSWER: "warning",
  FAILED: "negative", CANCELLED: "negative", SUSPENDED: "negative", RETURNED: "negative", REJECTED: "negative",
};

export function StatusBadge({ status, children }: { status: string; children: ReactNode }) {
  return <span className="status-badge" data-tone={tones[status] ?? "neutral"}><span aria-hidden="true" />{children}</span>;
}
