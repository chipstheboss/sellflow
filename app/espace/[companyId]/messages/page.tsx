import { BackLink, OrderReference } from "@/components/ui/page-links";
import Link from "next/link";
import { PrivateFrame } from "@/components/private-frame";
import { ResendMessage } from "@/components/message-actions";
import { AccessError, privatePage, rolePath } from "@/lib/auth/access";
import { externalMessageStatus, messageChannels, messageErrors, messageKinds, messageStatuses } from "@/lib/messages";
import { messageLog } from "@/services/message-log";
import { StatusBadge } from "@/components/ui/status-badge";

export const dynamic = "force-dynamic";
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });
const resendLabels = { PENDING: "Renvoi planifié", PUBLISHED: "Renvoi planifié", RUNNING: "Renvoi en cours",
  COMPLETED: "Renvoi terminé", FAILED: "Renvoi en échec", CANCELLED: "Renvoi annulé" };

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
  const path = `${home}/messages`;
  const filters = Object.fromEntries(Object.entries(searchParams).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const { journal, error } = await privatePage(path, async (actor) => {
    try { return { journal: await messageLog(actor, companyId, filters), error: null }; }
    catch (error) {
      if (error instanceof AccessError && error.status === 400) return { journal: null, error: error.message };
      throw error;
    }
  });
  const pageHref = (page: number) => `${path}?${new URLSearchParams({ ...filters, page: String(page) })}`;
  return <PrivateFrame title="Journal des messages" wide>
    <nav className="management-actions" aria-label="Journal">
      <BackLink href={home}>Retour à l’espace</BackLink><Link href={`${home}/notifications`}>Notifications</Link>
    </nav>
    <form action={path} className="management-section management-form">
      {filters.order && <><input type="hidden" name="order" value={filters.order} /><p>Journal filtré sur une commande.</p></>}
      <div className="management-grid">
        <label>Canal <select name="channel" defaultValue={filters.channel ?? ""}>
          <option value="">Tous les canaux</option>
          {Object.entries(messageChannels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Statut <select name="status" defaultValue={filters.status ?? ""}>
          <option value="">Tous les statuts</option>
          {Object.entries(messageStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Boutique <select name="store" defaultValue={filters.store ?? ""}>
          <option value="">Toutes les boutiques</option>
          {journal?.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
        </select></label>
        <label>Du <input type="date" name="from" defaultValue={filters.from} /></label>
        <label>Au <input type="date" name="to" defaultValue={filters.to} /></label>
      </div>
      <div className="management-actions"><button className="primary-button">Filtrer</button><Link href={path}>Réinitialiser</Link></div>
    </form>
    {error && <p className="management-error" role="alert">{error}</p>}
    {journal && <section className="management-section">
      <h2>Messages ({journal.total})</h2>
      {journal.messages.length ? <div className="finance-table" role="region" aria-label="Tableau des messages" tabIndex={0}><table>
        <thead><tr><th>Commande et boutique</th><th>Canal et modèle</th><th>Destinataire</th><th>Date</th><th>État et référence</th><th>Renvoi</th></tr></thead>
        <tbody>{journal.messages.map((message) => <tr key={message.id}>
          <th scope="row"><Link href={`${home}/commandes/${message.orderId}`}><OrderReference reference={message.reference} /></Link><p>{message.storeName}</p></th>
          <td>{messageChannels[message.channel]} · {messageKinds[message.kind]}<p>{message.customTemplate ? "Personnalisé" : "Par défaut"}</p></td>
          <td>{message.recipientMasked}</td>
          <td><time dateTime={message.createdAt.toISOString()}>{date.format(message.createdAt)}</time>
            {message.sentAt && <p>Envoyé {date.format(message.sentAt)}</p>}</td>
          <td><StatusBadge status={message.status}>{externalMessageStatus(message.providerStatus) ?? messageStatuses[message.status]}</StatusBadge>
            {message.errorCode && <p>{messageErrors[message.errorCode] ?? "Erreur d’envoi"}</p>}
            {message.providerReference && <p>Réf. masquée {message.providerReference}</p>}</td>
          <td>{message.resendStatus ? <span role="status">{resendLabels[message.resendStatus]}</span> : message.canResend
            ? <ResendMessage api={`/api/companies/${encodeURIComponent(companyId)}/messages/${message.id}/resend`}
              uncertain={message.status === "UNCERTAIN"} /> : "—"}</td>
        </tr>)}</tbody>
      </table></div> : <p>Aucun message pour ces filtres.</p>}
      {journal.pages > 1 && <nav aria-label="Pagination des messages" className="management-actions">
        {journal.page > 1 && <Link href={pageHref(journal.page - 1)}>Précédente</Link>}
        <span>Page {journal.page} sur {journal.pages}</span>
        {journal.page < journal.pages && <Link href={pageHref(journal.page + 1)}>Suivante</Link>}
      </nav>}
    </section>}
  </PrivateFrame>;
}
