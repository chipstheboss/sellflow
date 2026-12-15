import Link from "next/link";
import { BackLink } from "@/components/ui/page-links";
import { FinanceForm } from "@/components/finance-forms";
import { PrivateFrame } from "@/components/private-frame";
import { privatePage, rolePath } from "@/lib/auth/access";
import { financialDate, financialLabels } from "@/lib/finance";
import { financeOrder } from "@/services/finance";

export const dynamic = "force-dynamic";

export default async function Page(props: { params: Promise<{ companyId: string; orderId: string }> }) {
  const params = await props.params;

  const {
    companyId,
    orderId
  } = params;

  const home = rolePath(companyId, "MERCHANT");
  const path = `${home}/finances`;
  const order = await privatePage(`${path}/${orderId}`, (actor) => financeOrder(actor, companyId, orderId));
  const endpoint = `/api/companies/${encodeURIComponent(companyId)}/finance/${encodeURIComponent(orderId)}`;
  const today = financialDate(new Date());
  return <PrivateFrame title={`Finances · ${order.reference}`}>
    <nav className="management-actions" aria-label="Navigation financière">
      <BackLink href={path}>Toutes les finances</BackLink>
      <Link href={`${home}/commandes/${orderId}`}>Voir la commande</Link>
    </nav>
    <section className="management-section" aria-label="Situation financière">
      <h2>{financialLabels[order.status]}</h2>
      <p>{order.store}</p>
      <dl className="management-grid">
        <div><dt>COD attendu</dt><dd>{order.expected} MAD</dd></div>
        <div><dt>Encaissé par le transporteur</dt><dd>{order.collected === null ? "—" : `${order.collected} MAD`}</dd></div>
        <div><dt>Reversé au commerçant</dt><dd>{order.paidOut} MAD</dd></div>
        <div><dt>Solde à recevoir</dt><dd>{order.remaining} MAD</dd></div>
      </dl>
      {order.collectedOn && <p>Encaissement du <time dateTime={order.collectedOn}>{order.collectedOn}</time></p>}
    </section>
    {order.delivered && order.collected === null ? <section className="management-section">
      <h2>Encaissement du transporteur</h2>
      <FinanceForm key="collection" endpoint={`${endpoint}/collection`} collection initialAmount={order.expected} today={today} />
    </section> : order.collectedOn && order.remaining !== "0.00" ? <section className="management-section">
      <h2>Nouveau reversement</h2>
      <FinanceForm key="payout" endpoint={`${endpoint}/payouts`} collection={false} initialAmount={order.remaining} today={today} minDate={order.collectedOn} />
    </section> : !order.delivered && <p>L’encaissement peut être enregistré après livraison.</p>}
    <section className="management-section">
      <h2>Historique des reversements</h2>
      {order.payouts.length ? <div className="finance-table" role="region" aria-label="Tableau des reversements" tabIndex={0}><table>
        <thead><tr><th>Référence</th><th>Date du reversement</th><th>Montant</th></tr></thead>
        <tbody>{order.payouts.map((payout) => <tr key={payout.id}>
          <th scope="row">{payout.reference}</th><td><time dateTime={payout.paidOn}>{payout.paidOn}</time></td><td>{payout.amount} MAD</td>
        </tr>)}</tbody>
      </table></div> : <p>Aucun reversement enregistré.</p>}
    </section>
  </PrivateFrame>;
}
