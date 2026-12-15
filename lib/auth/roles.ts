import type { MembershipRole } from "@prisma/client";

export const membershipRoles = {
  MERCHANT: "Commerçant",
  AGENT: "Agent",
  DRIVER: "Livreur",
} satisfies Record<MembershipRole, string>;

export function isMembershipRole(value: unknown): value is MembershipRole {
  return typeof value === "string" && Object.hasOwn(membershipRoles, value);
}
