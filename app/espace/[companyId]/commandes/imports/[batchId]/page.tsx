import { BackLink, OrderReference } from "@/components/ui/page-links";
import Link from "next/link";
import { ImportForm } from "@/components/order-forms";
import { PrivateFrame } from "@/components/private-frame";
import { privatePage, rolePath } from "@/lib/auth/access";
import { importReport } from "@/services/order-import";

export const dynamic = "force-dynamic";

const states = { ACCEPTED: "Acceptée", DUPLICATE: "Doublon", REJECTED: "Rejetée", PENDING: "En attente" };

export default async function ImportBatchPage(props: { params: Promise<{ companyId: string; batchId: string }> }) {
  const params = await props.params;
  const { companyId, batchId } = params;
  const orders = `${rolePath(companyId, "MERCHANT")}/commandes`;
  const path = `${orders}/imports`;
  const api = `/api/companies/${encodeURIComponent(companyId)}/orders/imports`;
  const batch = await privatePage(`${path}/${batchId}`, (actor) => importReport(actor, companyId, batchId));
  const accepted = batch.rows.filter((row) => row.status === "ACCEPTED").length;
  const pending = batch.rows.filter((row) => row.status === "PENDING").length;
  return <PrivateFrame title={batch.fileName}>
    <BackLink href={path}>Retour aux imports</BackLink>
    <section className="management-section">
      <h2>Rapport du lot</h2>
      <p>{accepted} acceptée(s) · {batch.rows.length - accepted - pending} rejetée(s) · {pending} en attente</p>
      <ul className="space-list">
        {batch.rows.map((row) => <li key={row.rowNumber}>
          <div><strong>Ligne {row.rowNumber} · {states[row.status]}</strong><p>{row.externalReference}</p><p>{row.errorCode}</p></div>
          {row.order && <Link href={`${orders}/${row.order.id}`}><OrderReference reference={row.order.reference} /></Link>}
        </li>)}
      </ul>
    </section>
    <section className="management-section">
      <h2>Reprendre ce lot</h2>
      <p>Utilisez le même fichier ou corrigez les lignes rejetées à leur emplacement. Laissez les lignes acceptées intactes.</p>
      <ImportForm api={api} page={path} stores={[]} batch={batch} />
    </section>
  </PrivateFrame>;
}
