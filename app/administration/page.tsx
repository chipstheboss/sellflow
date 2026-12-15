import { StorefrontReview } from "@/components/storefront-review";
import { CompanyStatusButton } from "@/components/account-forms";
import { PrivateFrame } from "@/components/private-frame";
import Link from "next/link";
import { AccessError, privatePage } from "@/lib/auth/access";
import { platformOverview } from "@/services/platform-overview";
import { StatusBadge } from "@/components/ui/status-badge";

export const dynamic = "force-dynamic";
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });
export default async function Administration(
  props: { searchParams: Promise<Record<string, string | string[] | undefined>> }
) {
  const searchParams = await props.searchParams;
  const filters = Object.fromEntries(Object.entries(searchParams).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const { overview, error } = await privatePage("/administration", async (actor) => {
    try { return { overview: await platformOverview(actor, filters), error: null }; }
    catch (error) {
      if (!(error instanceof AccessError) || error.status !== 400) throw error;
      return { overview: await platformOverview(actor), error: error.message };
    }
  });
  const pageHref = (page: number) => `/administration?${new URLSearchParams({ q: overview.search, status: overview.status, page: String(page) })}`;
  return <PrivateFrame title="Administration de la plateforme" wide>
    <section className="management-grid" aria-label="Statistiques des entreprises">
      <div className="management-section"><h2>Espaces inscrits</h2><strong>{overview.total}</strong></div>
      <div className="management-section"><h2>Espaces actifs</h2><strong>{overview.active}</strong></div>
      <div className="management-section"><h2>Espaces suspendus</h2><strong>{overview.suspended}</strong></div>
    </section>
    <form action="/administration" className="management-section management-form">
      <div className="management-grid">
        <label>Rechercher une entreprise <input name="q" defaultValue={overview.search} maxLength={120} /></label>
        <label>Statut <select name="status" defaultValue={overview.status}>
          <option value="">Tous les statuts</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspendue</option>
        </select></label>
      </div>
      <div className="management-actions"><button className="primary-button">Filtrer</button><Link href="/administration">Réinitialiser</Link></div>
      {error && <p role="alert" className="management-error">{error}</p>}
    </form>
    <section className="management-section">
      <h2>Entreprises ({overview.hits})</h2>
      {overview.companies.length === 0 ? <p>Aucune entreprise pour ces critères.</p> : <div className="finance-table" role="region" aria-label="Tableau des entreprises" tabIndex={0}><table>
        <thead><tr><th>Entreprise</th><th>Créée le</th><th>Statut</th><th>Vitrine</th><th>Action</th></tr></thead>
        <tbody>{overview.companies.map((company) => <tr key={company.id}>
          <th scope="row">{company.name}</th><td><time dateTime={company.createdAt}>{date.format(new Date(company.createdAt))}</time></td>
          <td><StatusBadge status={company.status}>{company.status === "ACTIVE" ? "Active" : "Suspendue"}</StatusBadge></td>
          <td><StorefrontReview companyId={company.id} approval={company.storefrontApproval} active={company.status === "ACTIVE"} /></td>
          <td><CompanyStatusButton companyId={company.id} status={company.status} /></td>
        </tr>)}</tbody>
      </table></div>}
      {overview.pages > 1 && <nav className="management-actions" aria-label="Pagination des entreprises">
        {overview.page > 1 && <Link href={pageHref(overview.page - 1)}>Précédente</Link>}
        <span>Page {overview.page} sur {overview.pages}</span>
        {overview.page < overview.pages && <Link href={pageHref(overview.page + 1)}>Suivante</Link>}
      </nav>}
    </section>
  </PrivateFrame>;
}
