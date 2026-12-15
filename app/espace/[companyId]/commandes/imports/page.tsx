import { BackLink } from "@/components/ui/page-links";
import Link from "next/link";
import { ImportForm } from "@/components/order-forms";
import { PrivateFrame } from "@/components/private-frame";
import { privatePage, rolePath } from "@/lib/auth/access";
import { recentImports } from "@/services/order-import";

export const dynamic = "force-dynamic";

export default async function ImportsPage(props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  const { companyId } = params;
  const orders = `${rolePath(companyId, "MERCHANT")}/commandes`;
  const path = `${orders}/imports`;
  const api = `/api/companies/${encodeURIComponent(companyId)}/orders`;
  const { batches, stores } = await privatePage(path, (actor) => recentImports(actor, companyId));
  return <PrivateFrame title="Imports CSV">
    <nav className="management-actions" aria-label="Imports"><BackLink href={orders}>Retour aux commandes</BackLink><a href={`${api}/template`}>Télécharger le modèle CSV</a></nav>
    <section className="management-section">
      <h2>Importer des commandes</h2>
      <p>Utilisez le modèle UTF-8. Chaque ligne contient une commande, avec ses produits dans la colonne produits_json. Le fichier peut contenir jusqu’à 250 lignes.</p>
      <ImportForm api={`${api}/imports`} page={path} stores={stores} />
    </section>
    <section className="management-section">
      <h2>Lots récents</h2>
      {!batches.length ? <p>Aucun import enregistré.</p> : <ul className="space-list">
        {batches.map((batch) => <li key={batch.id}><Link href={`${path}/${batch.id}`}>{batch.fileName}</Link>
          <span>{batch.store.name} · {batch.status === "COMPLETED" ? "Terminé" : "À terminer"}</span></li>)}
      </ul>}
    </section>
  </PrivateFrame>;
}
