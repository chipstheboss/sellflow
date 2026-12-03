import { shopifyConfig } from "./config";
import { checkProvider, list, object, providerFetch, ProviderError } from "./http";

const orderQuery = /* GraphQL */ `
  query SellFlowOrder($id: ID!) {
    order(id: $id) {
      id
      cancelledAt
      displayFinancialStatus
      paymentGatewayNames
      email
      phone
      totalOutstandingSet { shopMoney { amount currencyCode } }
      shippingAddress { name phone address1 address2 city }
      lineItems(first: 50) {
        nodes { name quantity originalUnitPriceSet { shopMoney { amount currencyCode } } }
        pageInfo { hasNextPage }
      }
    }
  }
`;

export function shopifyOrderId(value: unknown) {
  return typeof value === "string" && /^gid:\/\/shopify\/Order\/\d{1,24}$/.test(value) ? value : null;
}

export function shopifyOrderInput(value: unknown, gateway: string, id: string) {
  const order = object(value);
  if (order.id !== id || order.cancelledAt || !["PENDING", "PARTIALLY_PAID"].includes(String(order.displayFinancialStatus))
    || !list(order.paymentGatewayNames).includes(gateway)) return null;
  const total = object(object(order.totalOutstandingSet).shopMoney);
  const address = object(order.shippingAddress);
  const lines = object(order.lineItems);
  if (total.currencyCode !== "MAD" || object(lines.pageInfo).hasNextPage !== false) return null;
  const items = list(lines.nodes).map((line) => {
    const item = object(line);
    const unit = object(object(item.originalUnitPriceSet).shopMoney);
    return { label: item.name, quantity: item.quantity, unitPrice: unit.currencyCode === "MAD" ? unit.amount : null };
  });
  return {
    externalReference: "SHOPIFY-" + id.split("/").at(-1),
    name: address.name, phone: address.phone || order.phone, email: order.email,
    city: address.city, address: [address.address1, address.address2].filter((line) => typeof line === "string" && line).join(", "),
    codAmount: total.amount, items,
  };
}

type Token = { value: string; expiresAt: number };
let cached: { domain: string; token: Promise<Token> } | undefined;

async function requestToken(config: NonNullable<ReturnType<typeof shopifyConfig>>) {
  const response = await providerFetch("https://" + config.domain + "/admin/oauth/access_token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: config.clientId, client_secret: config.secret }),
  });
  checkProvider(response);
  const data = object(await response.json());
  if (typeof data.access_token !== "string" || !data.access_token) throw new ProviderError("PROVIDER_RESPONSE_INVALID", false);
  const seconds = typeof data.expires_in === "number" && data.expires_in > 0 ? data.expires_in : 60;
  return { value: data.access_token, expiresAt: Date.now() + Math.max(1, seconds - 30) * 1000 };
}

async function accessToken(config: NonNullable<ReturnType<typeof shopifyConfig>>) {
  if (cached?.domain !== config.domain) cached = undefined;
  if (cached && (await cached.token).expiresAt <= Date.now()) cached = undefined;
  const entry = cached ??= { domain: config.domain, token: requestToken(config) };
  try { return (await entry.token).value; }
  catch (error) {
    if (cached === entry) cached = undefined;
    throw error;
  }
}

export async function fetchShopifyOrder(id: string) {
  const config = shopifyConfig();
  if (!config || !shopifyOrderId(id)) throw new ProviderError("INTEGRATION_UNAVAILABLE", false);
  const response = await providerFetch("https://" + config.domain + "/admin/api/" + config.version + "/graphql.json", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": await accessToken(config) },
    body: JSON.stringify({ query: orderQuery, variables: { id } }),
  });
  if (response.status === 401) {
    cached = undefined;
    throw new ProviderError("TOKEN_EXPIRED", true);
  }
  checkProvider(response);
  const data = object(await response.json());
  if (list(data.errors).length) {
    const transient = list(data.errors).some((error) => ["THROTTLED", "INTERNAL_SERVER_ERROR"].includes(String(object(object(error).extensions).code)));
    throw new ProviderError(transient ? "PROVIDER_UNAVAILABLE" : "SHOPIFY_QUERY_REJECTED", transient);
  }
  return shopifyOrderInput(object(data.data).order, config.gateway, id);
}

export function simulatedShopifyOrder(id: string) {
  return shopifyOrderInput({
    id, cancelledAt: null, displayFinancialStatus: "PENDING", paymentGatewayNames: ["COD démo"],
    email: "shopify-demo@example.test",
    totalOutstandingSet: { shopMoney: { amount: "249.00", currencyCode: "MAD" } },
    shippingAddress: { name: "Client Shopify Démo", phone: "+212600000090", address1: "12 rue Démo", city: "Casablanca" },
    lineItems: {
      nodes: [{ name: "Article démo", quantity: 2, originalUnitPriceSet: { shopMoney: { amount: "124.50", currencyCode: "MAD" } } }],
      pageInfo: { hasNextPage: false },
    },
  }, "COD démo", id);
}
