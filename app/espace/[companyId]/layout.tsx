import type { ReactNode } from "react";
import { TenantLayout } from "@/components/ui/tenant-layout";

export default async function Layout(props: { children: ReactNode; params: Promise<{ companyId: string }> }) {
  const params = await props.params;

  const {
    children
  } = props;

  return <TenantLayout companyId={params.companyId} role="MERCHANT">{children}</TenantLayout>;
}
