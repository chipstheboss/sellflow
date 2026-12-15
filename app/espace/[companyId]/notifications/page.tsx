import { BackLink, OrderReference } from "@/components/ui/page-links";
import Link from "next/link";
import { PrivateFrame } from "@/components/private-frame";
import { MarkRead } from "@/components/message-actions";
import { privatePage, rolePath } from "@/lib/auth/access";
import { notificationLabels } from "@/lib/messages";
import { notificationCenter } from "@/services/notifications";

export const dynamic = "force-dynamic";
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });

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
  const path = `${home}/notifications`;
  const unreadOnly = searchParams.unread === "1";
  const center = await privatePage(path, (actor) => notificationCenter(actor, companyId, {
    unread: unreadOnly ? "1" : undefined, page: typeof searchParams.page === "string" ? searchParams.page : undefined,
  }));
  const api = `/api/companies/${encodeURIComponent(companyId)}/notifications/center`;
  const pageHref = (page: number) => `${path}?page=${page}${unreadOnly ? "&unread=1" : ""}`;
  return <PrivateFrame title="Notifications">
    <nav className="management-actions" aria-label="Notifications">
      <BackLink href={home}>Retour à l’espace</BackLink><Link href={`${home}/messages`}>Journal des messages</Link>
    </nav>
    <section className="management-section">
      <div className="management-actions management-between">
        <h2>{center.unread} non lue{center.unread === 1 ? "" : "s"}</h2>
        {center.unread > 0 && <MarkRead api={api} />}
      </div>
      <nav aria-label="Filtrer les notifications" className="management-actions">
        <Link href={path} aria-current={!unreadOnly ? "page" : undefined}>Toutes</Link>
        <Link href={`${path}?unread=1`} aria-current={unreadOnly ? "page" : undefined}>Non lues</Link>
      </nav>
      {center.items.length === 0 ? <p>{unreadOnly ? "Aucune notification non lue." : "Aucune notification pour cet espace."}</p> : <ul className="space-list">
        {center.items.map((item) => <li key={item.id}>
          <div>
            <p><strong>{notificationLabels[item.type]}</strong>{!item.readAt && <span className="ml-2 text-accent">Non lue</span>}</p>
            <Link href={item.type === "MESSAGE_FAILED" ? `${home}/messages?order=${encodeURIComponent(item.order.id)}`
              : `${home}/commandes/${item.order.id}`}><OrderReference reference={item.order.reference} /></Link>
            <p className="text-sm text-muted"><time dateTime={item.createdAt.toISOString()}>{date.format(item.createdAt)}</time></p>
          </div>
          {!item.readAt && <MarkRead api={api} id={item.id} />}
        </li>)}
      </ul>}
      {center.pages > 1 && <nav aria-label="Pagination des notifications" className="management-actions">
        {center.page > 1 && <Link href={pageHref(center.page - 1)}>Précédente</Link>}
        <span>Page {center.page} sur {center.pages}</span>
        {center.page < center.pages && <Link href={pageHref(center.page + 1)}>Suivante</Link>}
      </nav>}
    </section>
  </PrivateFrame>;
}
