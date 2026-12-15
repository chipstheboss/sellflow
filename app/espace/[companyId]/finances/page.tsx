import { BackLink, OrderReference } from "@/components/ui/page-links";
import Link from "next/link";
import { PrivateFrame } from "@/components/private-frame";
import { AccessError, privatePage, rolePath } from "@/lib/auth/access";
import { financialLabels, financialMeasures } from "@/lib/finance";
import { financeList } from "@/services/finance";
import { StatusBadge } from "@/components/ui/status-badge";

export const dynamic = "force-dynamic";

export default async function Page(
  props: {
    params: Promise<{ companyId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;

  const {
    companyId
  } = params;

  const home = rolePath(companyId, "MERCHANT");
  const path = `${home}/finances`;
  const filters = Object.fromEntries(Object.entries(searchParams).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const { listing, error } = await privatePage(path, async (actor) => {
    try { return { listing: await financeList(actor, companyId, filters), error: null }; }
    catch (error) {
      if (error instanceof AccessError && error.status === 400) return { listing: null, error: error.message };
      throw error;
    }
  });
  const query = new URLSearchParams(filters);
  query.delete("page");
  const pageLink = (page: number) => `${path}?${new URLSearchParams({ ...Object.fromEntries(query), page: String(page) })}`;
  return <PrivateFrame title="Finances">
    <nav className="management-actions" aria-label="Finances"><BackLink href={home}>Retour à l’espace</BackLink></nav>
    <form className="management-section management-form" action={path}>
      <div className="management-grid">
        <label>Référence de commande <input name="q" defaultValue={filters.q} maxLength={120} /></label>
        <label>Boutique <select name="store" defaultValue={filters.store ?? ""}>
          <option value="">Toutes les boutiques</option>
          {listing?.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
        </select></label>
        <label>Statut financier <select name="status" defaultValue={filters.status ?? ""}>
          <option value="">Tous les statuts</option>
          {Object.entries(financialLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Indicateur <select name="measure" defaultValue={filters.measure ?? ""}>
          <option value="">Toutes les commandes</option>
          {Object.entries(financialMeasures).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Commandes créées à partir du <input type="date" name="from" defaultValue={filters.from} /></label>
        <label>Commandes créées jusqu’au <input type="date" name="to" defaultValue={filters.to} /></label>
      </div>
      <div className="management-actions"><button className="primary-button">Filtrer</button><Link href={path}>Réinitialiser les filtres</Link></div>
    </form>
    {error && <p role="alert" className="management-error">{error}</p>}
    {listing && <>
      <section className="management-grid" aria-label="Indicateurs financiers">
        <div className="management-section"><h2>COD attendu</h2><strong>{listing.totals.expected} MAD</strong></div>
        <div className="management-section"><h2>Encaissé</h2><strong>{listing.totals.collected} MAD</strong></div>
        <div className="management-section"><h2>Reversé</h2><strong>{listing.totals.paidOut} MAD</strong></div>
        <div className="management-section"><h2>Solde à recevoir</h2><strong>{listing.totals.remaining} MAD</strong></div>
      </section>
      <section className="management-section">
        <div className="management-actions management-between">
          <h2>Commandes ({listing.total})</h2>
          <a href={`/api/companies/${encodeURIComponent(companyId)}/finance/export?${query}`}>Exporter le CSV</a>
        </div>
        {listing.orders.length ? <div className="finance-table" role="region" aria-label="Tableau des finances" tabIndex={0}><table>
          <thead><tr><th>Commande</th><th>Boutique</th><th>Créée le</th><th>Statut</th><th>Attendu</th><th>Encaissé</th><th>Reversé</th><th>Solde</th></tr></thead>
          <tbody>{listing.orders.map((order) => <tr key={order.id}>
            <th scope="row"><Link href={`${path}/${order.id}`}><OrderReference reference={order.reference} /></Link></th>
            <td>{order.store}</td><td>{order.createdOn}</td><td><StatusBadge status={order.status}>{financialLabels[order.status]}</StatusBadge></td>
            <td>{order.expected} MAD</td><td>{order.collected === null ? "—" : `${order.collected} MAD`}</td>
            <td>{order.paidOut} MAD</td><td>{order.remaining} MAD</td>
          </tr>)}</tbody>
        </table></div> : <p>Aucune commande pour ces filtres.</p>}
        {listing.pages > 1 && <nav className="management-actions" aria-label="Pagination des finances">
          {listing.page > 1 && <Link href={pageLink(listing.page - 1)}>Page précédente</Link>}
          <span>Page {listing.page} sur {listing.pages}</span>
          {listing.page < listing.pages && <Link href={pageLink(listing.page + 1)}>Page suivante</Link>}
        </nav>}
      </section>
    </>}
  </PrivateFrame>;
}
