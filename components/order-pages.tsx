import { PrintSlip } from "./print-slip";
import { BackLink, OrderReference } from "@/components/ui/page-links";
import Link from "next/link";
import type { MembershipRole } from "@prisma/client";
import { PrivateFrame } from "./private-frame";
import { AssignmentForm, DecisionForm, OrderForm, OrderNote } from "./order-forms";
import { OrderFilters } from "./order-filters";
import { ConfirmationJournal } from "./confirmation-journal";
import { AccessError, privatePage, rolePath } from "@/lib/auth/access";
import { orderDetails, orderList, orderOptions } from "@/services/order-access";
import { codLabels, confirmationLabels, deliveryLabels } from "@/lib/orders/rules";
import { shipmentPanel } from "@/services/shipping";
import { ShippingPanel } from "./shipping-panel";
import { StatusBadge } from "./ui/status-badge";

type Query = Record<string, string | string[] | undefined>;
const historyLabels = {
  CREATED: "Création", UPDATED: "Modification", ASSIGNED: "Affectation", DRIVER_ASSIGNED: "Affectation de livraison", CONFIRMATION_CHANGED: "Décision de confirmation",
  DELIVERY_CHANGED: "Statut de livraison", COLLECTION_RECORDED: "Collecte", PAYOUT_RECORDED: "Reversement",
  AUTOMATION_EXECUTED: "Automatisation", DELIVERY_CORRECTED: "Correction de livraison",
};
const originLabels = { MERCHANT: "Commerçant", AGENT: "Agent", SYSTEM: "Système", CUSTOMER: "Client", DRIVER: "Livreur" };
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });

function StatusFilter({ label, name, value, options }: { label: string; name: string; value?: string; options: Record<string, string> }) {
  return <label>{label} <select name={name} defaultValue={value ?? ""}>
    <option value="">Tous</option>
    {Object.entries(options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
  </select></label>;
}

export async function OrdersListPage({ companyId, role, query }: { companyId: string; role: MembershipRole; query: Query }) {
  const home = rolePath(companyId, role);
  const path = `${home}/commandes`;
  const api = `/api/companies/${encodeURIComponent(companyId)}/orders`;
  const merchant = role === "MERCHANT";
  const filters = Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const { result, options, filterError } = await privatePage(path, async (actor) => {
    const options = await orderOptions(actor, companyId, [role]);
    try {
      return { result: await orderList(actor, companyId, [role], filters), options, filterError: null };
    } catch (error) {
      if (!(error instanceof AccessError) || error.status !== 400) throw error;
      return { result: await orderList(actor, companyId, [role]), options, filterError: error.message };
    }
  });
  const { orders, page, pages, total } = result;
  const agents = Object.fromEntries(options.agents.map((agent) => [agent.id, agent.name ?? agent.email ?? "Agent"]));
  const pageUrl = (number: number) => `${path}?${new URLSearchParams({ ...filters, page: String(number) })}`;
  const rows = <div className="finance-table" role="region" aria-label="Tableau des commandes" tabIndex={0}><table>
    <thead><tr>{merchant && <th scope="col">Choix</th>}<th scope="col">Commande</th><th scope="col">Client et boutique</th>
      <th scope="col">Montant</th><th scope="col">Confirmation</th><th scope="col">Livraison</th>
      {merchant && <><th scope="col">Paiement COD</th><th scope="col">Agent</th></>}
    </tr></thead>
    <tbody>{orders.map((order) => <tr key={order.id}>
      {merchant && <td><input type="checkbox" name="orders" value={order.id} aria-label={`Sélectionner ${order.reference}`} /></td>}
      <th scope="row"><Link href={`${path}/${order.id}`}><OrderReference reference={order.reference} /></Link><p>{date.format(order.createdAt)}</p></th>
      <td>{order.customer.name}<p>{order.shippingCity} · {order.store.name}</p></td>
      <td className="tabular-nums">{order.codAmount.toFixed(2)} MAD</td>
      <td><StatusBadge status={order.confirmationStatus}>{confirmationLabels[order.confirmationStatus]}</StatusBadge></td>
      <td><StatusBadge status={order.deliveryStatus}>{deliveryLabels[order.deliveryStatus]}</StatusBadge></td>
      {merchant && <>
        <td><StatusBadge status={order.codStatus}>{codLabels[order.codStatus]}</StatusBadge></td>
        <td>{order.assignedToMembershipId ? agents[order.assignedToMembershipId] ?? "Membre indisponible" : "Non affectée"}</td>
      </>}
    </tr>)}</tbody>
  </table></div>;
  return <PrivateFrame title={merchant ? "Commandes COD" : "Mes commandes affectées"}>
    <nav className="management-actions" aria-label="Navigation des commandes">
      <BackLink href={home}>Retour à l’espace</BackLink>
      {merchant && <><Link className="primary-button" href={`${path}/nouvelle`}>Nouvelle commande</Link><Link href={`${path}/imports`}>Imports CSV</Link></>}
      {merchant && <Link href={`${rolePath(companyId, role)}/livraisons`}>Prêtes à expédier</Link>}
    </nav>
    <form action={path} className="management-section account-form management-form">
      {filters.ready === "1" && <><input type="hidden" name="ready" value="1" /><p>Commandes prêtes à expédier</p></>}
      {filters.shipped === "1" && <><input type="hidden" name="shipped" value="1" /><p>Commandes déjà expédiées, quel que soit leur état de livraison actuel.</p></>}
      <div className="management-grid order-search">
        <label>Rechercher <input name="q" defaultValue={filters.q} placeholder="Référence, nom ou téléphone" maxLength={120} /></label>
      </div>
      <OrderFilters activeCount={["store", "agent", "from", "to", "confirmation", "delivery", "cod", "sort"].filter(key => filters[key] && !(key === "sort" && filters[key] === "newest")).length}>
      <div className="management-grid">
        <label>Boutique <select name="store" defaultValue={filters.store ?? ""}>
          <option value="">Toutes</option>{options.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
        </select></label>
        {merchant && <label>Agent <select name="agent" defaultValue={filters.agent ?? ""}>
          <option value="">Tous</option><option value="unassigned">Non affectées</option>
          {Object.entries(agents).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>}
        <label>Date de début <input type="date" name="from" defaultValue={filters.from} /></label>
        <label>Date de fin <input type="date" name="to" defaultValue={filters.to} /></label>
        <StatusFilter label="Confirmation" name="confirmation" value={filters.confirmation} options={confirmationLabels} />
        <StatusFilter label="Livraison" name="delivery" value={filters.delivery} options={deliveryLabels} />
        {merchant && <StatusFilter label="Paiement COD" name="cod" value={filters.cod} options={codLabels} />}
        <label>Tri <select name="sort" defaultValue={filters.sort ?? "newest"}>
          <option value="newest">Plus récentes</option><option value="oldest">Plus anciennes</option>
          <option value="amountAsc">Montant croissant</option><option value="amountDesc">Montant décroissant</option>
        </select></label>
      </div>
      </OrderFilters>
      <div className="management-actions"><button className="secondary-button">Filtrer</button><Link href={path}>Réinitialiser</Link></div>
      {filterError && <p role="alert" className="management-error">{filterError}</p>}
    </form>
    <p>{total} commande(s) · Page {page} sur {pages}</p>
    {total === 0 ? <p>Aucune commande pour ces critères.</p> : merchant
      ? <AssignmentForm api={`${api}/assignment`} agents={options.agents}>{rows}</AssignmentForm>
      : rows}
    <nav className="management-actions" aria-label="Pagination">
      {page > 1 && <Link href={pageUrl(page - 1)}>Précédente</Link>}
      {page < pages && <Link href={pageUrl(page + 1)}>Suivante</Link>}
    </nav>
  </PrivateFrame>;
}

export async function OrderDetailPage({ companyId, orderId, role, created }: {
  companyId: string; orderId: string; role: MembershipRole; created?: string;
}) {
  const home = `${rolePath(companyId, role)}/commandes`;
  const api = `/api/companies/${encodeURIComponent(companyId)}/orders`;
  const { order, options, shipping } = await privatePage(`${home}/${orderId}`, async (actor) => ({
    order: (await orderDetails(actor, companyId, orderId, [role])).order,
    options: role === "MERCHANT" ? await orderOptions(actor, companyId, [role]) : null,
    shipping: role === "MERCHANT" ? await shipmentPanel(actor, companyId, orderId) : null,
  }));
  const editable = order.deliveryStatus === "NOT_SHIPPED" && !order.shipment;
  const contact = order.customer;
  return <PrivateFrame title={order.reference}>
    <nav className="management-actions" aria-label="Commande">
      <BackLink href={home}>Retour aux commandes</BackLink>
      {role === "MERCHANT" && <Link href={`${rolePath(companyId, role)}/finances/${order.id}`}>Voir les finances</Link>}
    </nav>
    {created === "1" && <p className="management-success" role="status">Commande créée.</p>}
    <section className="management-section">
      <h2>Suivi de la commande</h2>
      <p>{order.store.name} · {date.format(order.createdAt)} · {order.source === "STOREFRONT" ? "Vitrine SellFlow" : order.source === "SHOPIFY" ? "Shopify" : order.source === "CSV" ? "Import CSV" : "Saisie manuelle"}</p>
      {order.externalReference && <p>Référence externe · {order.externalReference}</p>}
      <ul className="order-statuses">
        <li><StatusBadge status={order.confirmationStatus}>Confirmation · {confirmationLabels[order.confirmationStatus]}</StatusBadge></li>
        <li><StatusBadge status={order.deliveryStatus}>Livraison · {deliveryLabels[order.deliveryStatus]}</StatusBadge></li>
        {role === "MERCHANT" && <li><StatusBadge status={order.codStatus}>COD · {codLabels[order.codStatus]}</StatusBadge></li>}
      </ul>
      <p><strong>{order.codAmount.toFixed(2)} MAD</strong> à encaisser</p>
    </section>
    <section className="management-section">
      <h2>Client et livraison</h2>
      <p>{contact.name} · {contact.phone}{contact.email ? ` · ${contact.email}` : ""}</p>
      <p>{order.shippingAddress}, {order.shippingCity}</p>
      <h2>Produits</h2>
      {order.items.length === 0 ? <p>Aucun produit enregistré.</p> : <ul className="space-list">
        {order.items.map((item) => <li key={item.id}><span>{item.label}</span><span>{item.quantity} × {item.unitPrice.toFixed(2)} MAD</span></li>)}
      </ul>}
      {order.internalNote && <p>Note interne · {order.internalNote}</p>}
    </section>
    {role === "MERCHANT" && shipping?.shipment && <PrintSlip>
      <header><b>SellFlow · {order.store.name}</b><h1>Bon de livraison</h1>
        <p>{order.reference}</p></header>
      <p>Expédition du {shipping.shipment.date.split("-").reverse().join("/")} · {shipping.shipment.carrier}</p>
      <p>Suivi <strong>{shipping.shipment.number}</strong> · {deliveryLabels[order.deliveryStatus]}</p>
      <h2>Destinataire</h2>
      <p>{contact.name} · {contact.phone}</p><p>{order.shippingAddress}, {order.shippingCity}</p>
      <table><thead><tr><th>Article</th><th>Quantité</th><th>Prix unitaire</th></tr></thead>
        <tbody>{order.items.map(item => <tr key={item.id}><td>{item.label}</td><td>{item.quantity}</td>
          <td>{item.unitPrice.toFixed(2)} MAD</td></tr>)}</tbody></table>
      <footer><h2>Montant de la commande · {order.codAmount.toFixed(2)} MAD</h2>
        <p>Paiement à la livraison</p>
        <div><span>Signature du livreur</span><span>Signature du destinataire</span></div></footer>
    </PrintSlip>}
    {shipping && <ShippingPanel panel={shipping} api={`${api}/${order.id}/shipment`} management={`${rolePath(companyId, role)}/boutiques/${order.store.id}`} />}
    {options && <>
      <section className="management-section" aria-label="Journal des confirmations">
        <h2>Journal des confirmations</h2>
        <Link href={`${rolePath(companyId, role)}/messages?order=${encodeURIComponent(order.id)}`}>Ouvrir le journal des messages</Link>
        <ConfirmationJournal api={`${api}/${order.id}/confirmation`} sendable={order.confirmationStatus === "TO_PROCESS" || order.confirmationStatus === "PENDING"} />
      </section>
      <section className="management-section">
        <h2>Affectation</h2>
        <AssignmentForm api={`${api}/assignment`} agents={options.agents} orderId={order.id} selected={order.assignedToMembershipId} />
      </section>
      <section className="management-section">
        <h2>Modifier la commande</h2>
        {editable ? <OrderForm api={`${api}/${order.id}`} page={home} initial={{
          storeId: order.store.id, ...contact, address: order.shippingAddress, city: order.shippingCity,
          verifiedEmail: order.source === "STOREFRONT", pricingLocked: order.confirmationStatus === "CONFIRMED",
          externalReference: order.externalReference, internalNote: order.internalNote, codAmount: order.codAmount.toFixed(2),
          items: order.items.map((item) => ({ ...item, unitPrice: item.unitPrice.toFixed(2) })),
        }} /> : <>
          <p>Les coordonnées, les lignes et le montant sont verrouillés après expédition.</p>
          <OrderNote api={`${api}/${order.id}`} note={order.internalNote} />
        </>}
      </section>
    </>}
    {(order.confirmationStatus === "TO_PROCESS" || order.confirmationStatus === "PENDING") && <section className="management-section">
      <h2>Décision par téléphone</h2>
      <DecisionForm api={`${api}/${order.id}/decision`} pending={order.confirmationStatus === "PENDING"} />
    </section>}
    <section className="management-section">
      <h2>Historique chronologique</h2>
      {!order.history.length ? <p>Aucun événement enregistré.</p> : <ol className="space-list">
        {order.history.map((event) => <li key={event.id}><div>
          <strong>{historyLabels[event.event]}</strong> · {originLabels[event.origin]}
          <p>{event.note}</p>
          {event.nextConfirmation && <p>{event.previousConfirmation ? `${confirmationLabels[event.previousConfirmation]} → ` : ""}{confirmationLabels[event.nextConfirmation]}</p>}
          {event.nextDelivery && <p>{event.previousDelivery ? `${deliveryLabels[event.previousDelivery]} → ` : ""}{deliveryLabels[event.nextDelivery]}</p>}
          {event.nextCod && <p>{event.previousCod ? `${codLabels[event.previousCod]} → ` : ""}{codLabels[event.nextCod]}</p>}
        </div><time dateTime={event.createdAt.toISOString()}>{date.format(event.createdAt)}</time></li>)}
      </ol>}
    </section>
  </PrivateFrame>;
}
