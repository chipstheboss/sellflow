import type { ReactNode } from "react";
import type { MembershipRole } from "@prisma/client";
import { notFound, redirect } from "next/navigation";
import { AccessError, getActor, rolePath, tenantAccess } from "@/lib/auth/access";
import { WorkspaceShell } from "./workspace-shell";

export async function TenantLayout({ children, companyId, role }: { children: ReactNode; companyId: string; role: MembershipRole }) {
  const actor = await getActor();
  if (!actor) return <>{children}</>;
  try {
    const { company, unread } = await tenantAccess(actor, companyId, [role], async (tx, context) => ({
      company: context.company, unread: role === "MERCHANT" ? await tx.notification.count({
        where: { companyId, recipientMembershipId: context.membership.id, readAt: null },
      }) : 0,
    }));
    return <WorkspaceShell role={role} name={company.name} home={rolePath(companyId, role)}
      account={actor.name ?? actor.email ?? "Mon compte"} unread={unread}>{children}</WorkspaceShell>;
  } catch (error) {
    if (error instanceof AccessError && error.status === 403) redirect("/403");
    if (error instanceof AccessError) notFound();
    throw error;
  }
}
