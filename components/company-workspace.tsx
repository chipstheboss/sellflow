import type { MembershipRole } from "@prisma/client";
import Link from "next/link";
import { InvitationForm } from "./account-forms";
import { PrivateFrame } from "./private-frame";
import { privatePage, rolePath } from "@/lib/auth/access";
import { orderList } from "@/services/order-access";

export async function CompanyWorkspace({ companyId, role }: { companyId: string; role: MembershipRole }) {
  const { company, orders } = await privatePage(rolePath(companyId, role), (actor) => orderList(actor, companyId, [role]));
  return <PrivateFrame title={company.name}>
    <nav className="management-actions" aria-label="Espace de travail">
      <Link href="/espaces">Changer d’espace</Link>
      <Link href={`${rolePath(companyId, role)}/commandes`}>Voir les commandes</Link>
      {role === "MERCHANT" && <Link href={`${rolePath(companyId, role)}/gestion`}>Gérer l’entreprise</Link>}
    </nav>
    <section className="workspace-section">
      <h2>{role === "AGENT" ? "Mes commandes affectées" : "Commandes"}</h2>
      {orders.length === 0 ? <p>Aucune commande à afficher.</p> : <ul className="space-list">
        {orders.map((order) => <li key={order.id}><Link href={`${rolePath(companyId, role)}/commandes/${order.id}`}>{order.reference}</Link><span>{order.shippingCity}</span></li>)}
      </ul>}
    </section>
    {role === "MERCHANT" && <section className="workspace-section">
      <h2>Inviter un membre</h2><InvitationForm companyId={companyId} />
    </section>}
  </PrivateFrame>;
}
