import { CompanyWorkspace } from "@/components/company-workspace";

export const dynamic = "force-dynamic";
export default async function MerchantSpace(props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  return <CompanyWorkspace companyId={params.companyId} role="MERCHANT" />;
}
