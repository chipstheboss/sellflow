import { CompanyWorkspace } from "@/components/company-workspace";

export const dynamic = "force-dynamic";
export default function AgentSpace({ params }: { params: { companyId: string } }) {
  return <CompanyWorkspace companyId={params.companyId} role="AGENT" />;
}
