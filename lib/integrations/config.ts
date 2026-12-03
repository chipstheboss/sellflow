import { createHash } from "node:crypto";

export type IntegrationScope = { companyId: string; storeId: string };
type Provider = "shopify" | "whatsapp" | "carrier";
export const integrationPurpose = "INTEGRATION";

export function integrationMode() {
  const mode = process.env.SELLFLOW_V2_MODE;
  return mode === "simulated" || mode === "live" ? mode : "off";
}

export function liveScope(): IntegrationScope | null {
  const companyId = process.env.SELLFLOW_V2_COMPANY_ID;
  const storeId = process.env.SELLFLOW_V2_STORE_ID;
  return companyId && storeId ? { companyId, storeId } : null;
}

export function shopifyConfig() {
  const domain = process.env.SHOPIFY_SHOP_DOMAIN?.trim().toLowerCase();
  const clientId = process.env.SHOPIFY_CLIENT_ID;
  const secret = process.env.SHOPIFY_CLIENT_SECRET;
  const gateway = process.env.SHOPIFY_COD_GATEWAY?.trim();
  const version = process.env.SHOPIFY_API_VERSION || "2026-10";
  if (!domain || !/^[a-z0-9][a-z0-9-]{0,62}\.myshopify\.com$/.test(domain)
    || !clientId || !secret || !gateway || !/^20\d{2}-(01|04|07|10)$/.test(version)) return null;
  return { domain, clientId, secret, gateway, version };
}

export function whatsappConfig() {
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const secret = process.env.WHATSAPP_APP_SECRET;
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
  const version = process.env.WHATSAPP_API_VERSION;
  const confirmation = process.env.WHATSAPP_CONFIRMATION_TEMPLATE;
  const reminder = process.env.WHATSAPP_REMINDER_TEMPLATE;
  const thankYou = process.env.WHATSAPP_THANK_YOU_TEMPLATE;
  const language = process.env.WHATSAPP_TEMPLATE_LANGUAGE || "fr";
  if (!phoneId || !/^\d{5,30}$/.test(phoneId) || !accessToken || !secret || !verifyToken
    || !version || !/^v\d{1,3}\.\d+$/.test(version) || !confirmation) return null;
  return { phoneId, accessToken, secret, verifyToken, version, confirmation, reminder, thankYou, language };
}

export function carrierConfig() {
  const endpoint = process.env.CARRIER_API_URL;
  const token = process.env.CARRIER_API_TOKEN;
  const secret = process.env.CARRIER_WEBHOOK_SECRET;
  const carrierId = process.env.CARRIER_ID;
  if (!endpoint || !token || !secret || !carrierId) return null;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    if (!url.pathname.endsWith("/")) url.pathname += "/";
    return { url, token, secret, carrierId };
  } catch { return null; }
}

export function available(provider: Provider, scope: IntegrationScope) {
  const mode = integrationMode();
  if (mode === "simulated") return true;
  if (mode !== "live") return false;
  const target = liveScope();
  if (scope.companyId !== target?.companyId || scope.storeId !== target?.storeId) return false;
  return Boolean(provider === "shopify" ? shopifyConfig() : provider === "whatsapp" ? whatsappConfig() : carrierConfig());
}

export function carrierBinding() {
  const config = carrierConfig();
  return config ? createHash("sha256").update(JSON.stringify([config.carrierId, config.url.href])).digest("hex") : null;
}

export function carrierCreateKey(orderId: string) { return "carrier-create:" + orderId; }
