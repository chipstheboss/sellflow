import { CompanyWorkspace } from "@/components/company-workspace";

export const dynamic = "force-dynamic";
export default function MerchantSpace({ params }: { params: { companyId: string } }) {
  return <CompanyWorkspace companyId={params.companyId} role="MERCHANT" />;
}
