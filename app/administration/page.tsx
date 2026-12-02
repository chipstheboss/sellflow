import { CompanyStatusButton } from "@/components/account-forms";
import { PrivateFrame } from "@/components/private-frame";
import { privatePage } from "@/lib/auth/access";
import { platformCompanies } from "@/services/accounts";

export const dynamic = "force-dynamic";
export default async function Administration() {
  const companies = await privatePage("/administration", platformCompanies);
  return <PrivateFrame title="Administration de la plateforme">
    <h2>Entreprises</h2>
    {companies.length === 0 ? <p>Aucune entreprise.</p> : <ul className="space-list">
      {companies.map((company) => <li key={company.id}>
        <div><strong>{company.name}</strong><p>{company.status === "ACTIVE" ? "Active" : "Suspendue"} · Créée le {company.createdAt.toLocaleDateString("fr-FR")}</p></div>
        <CompanyStatusButton companyId={company.id} status={company.status} />
      </li>)}
    </ul>}
  </PrivateFrame>;
}
