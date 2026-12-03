import type { ReactNode } from "react";
import { TenantLayout } from "@/components/ui/tenant-layout";

export default function Layout({ children, params }: { children: ReactNode; params: { companyId: string } }) {
  return <TenantLayout companyId={params.companyId} role="MERCHANT">{children}</TenantLayout>;
}
