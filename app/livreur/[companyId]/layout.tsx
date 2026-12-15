import type { ReactNode } from "react";
import { TenantLayout } from "@/components/ui/tenant-layout";

export default async function DriverLayout({ children, params }: {
  children: ReactNode; params: Promise<{ companyId: string }>;
}) {
  const { companyId } = await params;
  return <TenantLayout companyId={companyId} role="DRIVER">{children}</TenantLayout>;
}
