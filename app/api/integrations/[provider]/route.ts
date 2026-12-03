import { timingSafeEqual } from "node:crypto";
import { available, carrierConfig, integrationMode, liveScope, shopifyConfig, whatsappConfig } from "@/lib/integrations/config";
import { carrierObservation } from "@/lib/integrations/carrier";
import { eventKey, externalId, limitedBody, object, signatureMatches } from "@/lib/integrations/http";
import { shopifyOrderId } from "@/lib/integrations/shopify";
import { whatsappUpdates } from "@/lib/integrations/whatsapp";
import { withCompany } from "@/repositories/database";
import { enqueueIntegration, type IntegrationTask } from "@/services/integration-jobs";

type Context = { params: Promise<{ provider: string }> };
const headers = { "Cache-Control": "no-store" };
const empty = (status: number) => new Response(null, { status, headers });

export async function GET(request: Request, context: Context) {
  const { provider } = await context.params;
  const scope = liveScope();
  const config = whatsappConfig();
  if (provider !== "whatsapp" || integrationMode() !== "live" || !scope || !available("whatsapp", scope) || !config) return empty(404);
  const params = new URL(request.url).searchParams;
  const token = Buffer.from(params.get("hub.verify_token") ?? "");
  const expected = Buffer.from(config.verifyToken);
  const challenge = params.get("hub.challenge");
  if (params.get("hub.mode") !== "subscribe" || !challenge || !/^\d{1,100}$/.test(challenge)
    || token.length !== expected.length || !timingSafeEqual(token, expected)) return empty(403);
  return new Response(challenge, { headers: { ...headers, "Content-Type": "text/plain" } });
}

export async function POST(request: Request, context: Context) {
  const { provider } = await context.params;
  const scope = liveScope();
  if (integrationMode() !== "live" || !scope || (provider !== "shopify" && provider !== "whatsapp" && provider !== "carrier")
    || !available(provider, scope)) return empty(404);
  const shop = provider === "shopify" ? shopifyConfig() : null;
  const whatsapp = provider === "whatsapp" ? whatsappConfig() : null;
  const carrier = provider === "carrier" ? carrierConfig() : null;
  const secret = shop?.secret ?? whatsapp?.secret ?? carrier?.secret;
  if (!secret) return empty(404);
  const signatureHeader = shop ? "x-shopify-hmac-sha256" : whatsapp ? "x-hub-signature-256" : "x-sellflow-signature";
  const signature = request.headers.get(signatureHeader);
  if (!signature) return empty(401);
  try {
    const raw = await limitedBody(request);
    if (!raw) return empty(413);
    if (!signatureMatches(raw, signature, secret, shop ? "base64" : "hex")) return empty(401);
    let payload: unknown;
    try { payload = JSON.parse(raw.toString("utf8")); } catch { return empty(400); }
    let tasks: IntegrationTask[];
    if (shop) {
      if (request.headers.get("x-shopify-shop-domain")?.toLowerCase() !== shop.domain) return empty(403);
      if (request.headers.get("x-shopify-topic") !== "orders/create") return empty(204);
      const id = shopifyOrderId(object(payload).admin_graphql_api_id);
      const delivery = externalId(request.headers.get("x-shopify-event-id") ?? request.headers.get("x-shopify-webhook-id"));
      if (!id || !delivery) return empty(400);
      tasks = [{ key: eventKey("shopify", scope.storeId, shop.domain, delivery), mode: "live", action: "SHOPIFY_ORDER", data: { id } }];
    } else if (whatsapp) {
      tasks = whatsappUpdates(payload, whatsapp.phoneId).map(({ reference, status, observedAt }) => ({
        key: eventKey("whatsapp", scope.storeId, reference, status, observedAt), mode: "live", action: "WHATSAPP_STATUS",
        data: { reference, status, observedAt },
      }));
    } else {
      const observation = carrierObservation(payload);
      const id = externalId(object(payload).eventId);
      if (!observation || !id) return empty(400);
      tasks = [{ key: eventKey("carrier", scope.storeId, observation.clientReference, id), mode: "live", action: "CARRIER_STATUS", data: observation }];
    }
    if (!tasks.length) return empty(204);
    const saved = await withCompany(scope.companyId, async (tx) => {
      const store = await tx.store.findFirst({ where: { companyId: scope.companyId, id: scope.storeId, active: true }, select: { id: true } });
      if (!store) return false;
      await enqueueIntegration(tx, scope, tasks);
      return true;
    });
    return empty(saved ? 204 : 503);
  } catch {
    console.error("SellFlow: échec de persistance webhook");
    return empty(503);
  }
}
