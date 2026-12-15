import { BackLink } from "@/components/ui/page-links";
import Link from "next/link";
import { membershipRoles } from "@/lib/auth/roles";
import { InvitationForm } from "@/components/account-forms";
import { CompanyNameForm, MemberEditor, RevokeInvitation } from "@/components/management-forms";
import { PrivateFrame } from "@/components/private-frame";
import { privatePage, rolePath } from "@/lib/auth/access";
import { companySettings } from "@/services/management";

export const dynamic = "force-dynamic";

export default async function CompanyManagement(props: { params: Promise<{ companyId: string }> }) {
  const params = await props.params;
  const { companyId } = params;
  const home = rolePath(companyId, "MERCHANT");
  const settings = await privatePage(`${home}/gestion`, (actor) => companySettings(actor, companyId));
  const apiBase = `/api/companies/${encodeURIComponent(companyId)}`;
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });
  return <PrivateFrame title="Entreprise et équipe">
    <BackLink href={home}>Retour à l’espace commerçant</BackLink>
    <section className="management-section" aria-labelledby="company-heading">
      <h2 id="company-heading">Entreprise</h2>
      <CompanyNameForm endpoint={`${apiBase}/settings`} name={settings.company.name} />
    </section>
    <section className="management-section" aria-labelledby="stores-heading">
      <div className="management-actions management-between">
        <h2 id="stores-heading">Boutiques</h2>
        <Link className="primary-button" href={`${home}/boutiques/nouvelle`}>Nouvelle boutique</Link>
      </div>
      {settings.stores.length === 0 ? <p>Aucune boutique dans cet espace.</p> : <ul className="space-list">
        {settings.stores.map((store) => <li key={store.id}>
          <div><strong>{store.name}</strong><p>{store.city} · {store.active ? "Active" : "Désactivée"} · {store._count.orders} commande(s)</p></div>
          <Link href={`${home}/boutiques/${encodeURIComponent(store.id)}`} aria-label={`Configurer ${store.name}`}>Configurer</Link>
        </li>)}
      </ul>}
    </section>
    <section className="management-section" aria-labelledby="team-heading">
      <h2 id="team-heading">Équipe</h2>
      <ul className="space-list management-team">
        {settings.members.map((member) => <li key={member.id}>
          <div>
            <strong>{member.name ?? member.email ?? "Membre"}</strong>
            {member.name && member.email && <p>{member.email}</p>}
            <p>{membershipRoles[member.role]} · {member.active ? "Actif" : "Désactivé"}</p>
          </div>
          {member.isSelf ? <span>Votre compte</span> : <MemberEditor endpoint={`${apiBase}/members/${encodeURIComponent(member.id)}`} member={member} />}
        </li>)}
      </ul>
    </section>
    <section className="management-section" aria-labelledby="invitations-heading">
      <h2 id="invitations-heading">Invitations</h2>
      <InvitationForm companyId={companyId} />
      {settings.invitations.length === 0 ? <p>Aucune invitation en attente.</p> : <ul className="space-list">
        {settings.invitations.map((item) => <li key={item.id}>
          <div><strong>{item.email}</strong><p>{membershipRoles[item.role]} · Expire le {date.format(item.expiresAt)}</p></div>
          <RevokeInvitation endpoint={`${apiBase}/invitations/${encodeURIComponent(item.id)}`} />
        </li>)}
      </ul>}
    </section>
  </PrivateFrame>;
}
