import { BackLink } from "@/components/ui/page-links";
import { CarrierEditor, StoreForm, TemplateEditor, ToggleStore } from "@/components/management-forms";
import { PrivateFrame } from "@/components/private-frame";
import { privatePage, rolePath, tenantAccess } from "@/lib/auth/access";
import { templateChannels, templateKinds, templateLabels } from "@/lib/management/config";
import { storeSettings } from "@/services/management";
import { automationSettings } from "@/services/automation-settings";
import { AutomationPanel } from "@/components/automation-panel";
import { IntegrationPanel } from "@/components/integration-panel";
import { integrationOverview } from "@/services/integrations";
import { integrationMode } from "@/lib/integrations/config";
import { StorefrontSettings } from "@/components/storefront-settings";
import { manageCatalogue } from "@/services/storefront";

export const dynamic = "force-dynamic";

export default async function StoreManagement(
  props: {
    params: Promise<{ companyId: string; storeId: string }>; searchParams: Promise<{ created?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const { companyId, storeId } = params;
  const merchantHome = rolePath(companyId, "MERCHANT");
  const pageBase = `${merchantHome}/boutiques`;
  const page = `${pageBase}/${encodeURIComponent(storeId)}`;
  const apiBase = `/api/companies/${encodeURIComponent(companyId)}/stores`;
  const detail = await privatePage(page, (actor) => storeId === "nouvelle"
    ? tenantAccess(actor, companyId, ["MERCHANT"], async () => null)
    : Promise.all([
      storeSettings(actor, companyId, storeId), automationSettings(actor, companyId, storeId),
      integrationMode() === "off" ? null : integrationOverview(actor, companyId, storeId),
      manageCatalogue(actor, companyId, storeId),
    ]));
  const [store, automations, integrations, catalogue] = detail ?? [null, null, null, null];
  const endpoint = `${apiBase}/${encodeURIComponent(storeId)}`;

  return <PrivateFrame title={store?.name ?? "Nouvelle boutique"}>
    <BackLink href={`${merchantHome}/gestion`}>Retour à la gestion de l’entreprise</BackLink>
    {store && searchParams.created === "1" && <p className="management-success" role="status">Boutique créée.</p>}
    <section className="management-section" aria-labelledby="profile-heading">
      <div className="management-actions management-between"><h2 id="profile-heading">Profil de la boutique</h2>
        {store && <span>{store.active ? "Active" : "Désactivée"}</span>}
      </div>
      <StoreForm apiBase={apiBase} pageBase={pageBase} profile={store ?? undefined} simulation={integrationMode() === "simulated"} whatsapp={integrations?.whatsapp} />
      {store && <ToggleStore endpoint={endpoint} active={store.active} />}
    </section>
    {store && <>
      {catalogue && <StorefrontSettings api={`${endpoint}/catalogue`} path={`/boutiques/${encodeURIComponent(store.id)}`} catalogue={catalogue} />}
      <section className="management-section" aria-labelledby="carriers-heading">
        <h2 id="carriers-heading">Transporteurs</h2>
        {store.carriers.map((carrier) => <details className="management-box" key={carrier.id}>
          <summary>{carrier.name} · {carrier.active ? "Actif" : "Désactivé"}</summary>
          <CarrierEditor carrier={carrier} endpoint={`${endpoint}/carriers`} />
        </details>)}
        <details className="management-box" open={store.carriers.length === 0}>
          <summary>Nouveau transporteur</summary>
          <CarrierEditor endpoint={`${endpoint}/carriers`} />
        </details>
      </section>
      <section className="management-section" aria-labelledby="templates-heading">
        <h2 id="templates-heading">Modèles de messages</h2>
        {templateChannels.filter(channel => channel !== "SMS" || integrationMode() === "simulated").map((channel) => <div className="management-template-group" key={channel}>
          <h3>{channel === "EMAIL" ? "E-mail" : "SMS"}</h3>
          {templateKinds.map((kind) => {
            const template = store.templates.find((item) => item.channel === channel && item.kind === kind);
            return <details className="management-box" key={kind}>
              <summary>{templateLabels[kind]} · {template ? "Personnalisé" : "Par défaut"}</summary>
              <TemplateEditor endpoint={`${endpoint}/templates`} channel={channel} kind={kind} template={template} />
            </details>;
          })}
        </div>)}
      </section>
      {integrations && <IntegrationPanel api={`${endpoint}/integrations`} data={integrations} />}
      {automations && <AutomationPanel api={`${endpoint}/automations`} ordersPage={`${merchantHome}/commandes`} initial={automations} simulation={integrationMode() === "simulated"} whatsapp={integrations?.whatsapp} />}
    </>}
  </PrivateFrame>;
}
