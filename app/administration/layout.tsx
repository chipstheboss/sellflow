import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/access";
import { WorkspaceShell } from "@/components/ui/workspace-shell";

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await getActor();
  if (!actor) return <>{children}</>;
  if (!actor.isPlatformAdmin) redirect("/403");
  return <WorkspaceShell home="/administration" name="Plateforme SellFlow" account={actor.name ?? actor.email ?? "Mon compte"}
    role="ADMIN" unread={0}>{children}</WorkspaceShell>;
}
