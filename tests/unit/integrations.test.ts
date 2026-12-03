import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { available, carrierBinding } from "../../lib/integrations/config";
import { carrierObservation, createShipment } from "../../lib/integrations/carrier";
import { eventKey, signatureMatches } from "../../lib/integrations/http";
import { fetchShopifyOrder, shopifyOrderId, shopifyOrderInput, simulatedShopifyOrder } from "../../lib/integrations/shopify";
import { acceptsWhatsappStatus, sendWhatsapp, whatsappUpdates } from "../../lib/integrations/whatsapp";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Shopify", () => {
  const id = "gid://shopify/Order/249";
  it("recognizes only order IDs and maps an unpaid MAD order through the shared input shape", () => {
    expect(shopifyOrderId(id)).toBe(id);
    expect(shopifyOrderId("gid://shopify/Product/249")).toBeNull();
    expect(simulatedShopifyOrder(id)).toMatchObject({ codAmount: "249.00", externalReference: "SHOPIFY-249" });
    const order = { id, displayFinancialStatus: "PAID", paymentGatewayNames: ["COD"], totalOutstandingSet: { shopMoney: { currencyCode: "MAD", amount: "249.00" } } };
    expect(shopifyOrderInput(order, "COD", id)).toBeNull();
    expect(shopifyOrderInput({ ...order, displayFinancialStatus: "PENDING" }, "Other", id)).toBeNull();
  });

  it("exchanges Shopify client credentials and sends the order query to Admin GraphQL", async () => {
    vi.stubEnv("SHOPIFY_SHOP_DOMAIN", "sellflow-unit.myshopify.com");
    vi.stubEnv("SHOPIFY_CLIENT_ID", "fixture-client");
    vi.stubEnv("SHOPIFY_CLIENT_SECRET", "fixture-secret");
    vi.stubEnv("SHOPIFY_COD_GATEWAY", "COD");
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ access_token: "fake-token", expires_in: 60 }))
      .mockResolvedValueOnce(Response.json({ data: { order: null } }));
    vi.stubGlobal("fetch", fetch);
    await expect(fetchShopifyOrder(id)).resolves.toBeNull();
    expect(fetch.mock.calls[0][0]).toBe("https://sellflow-unit.myshopify.com/admin/oauth/access_token");
    expect(fetch.mock.calls[0][1].body.get("grant_type")).toBe("client_credentials");
    expect(fetch.mock.calls[1][0]).toContain("/graphql.json");
    expect(fetch.mock.calls[1][1].headers["X-Shopify-Access-Token"]).toBe("fake-token");
    expect(JSON.parse(fetch.mock.calls[1][1].body).variables).toEqual({ id });
  });
});

describe("WhatsApp", () => {
  it("isolates statuses by number and keeps delivered/read from regressing", () => {
    const message = { id: "wamid.test", timestamp: String(Math.floor(Date.now() / 1000)), status: "read" };
    const payload = { entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "12345" }, statuses: [message] } }] }] };
    expect(whatsappUpdates(payload, "99999")).toEqual([]);
    expect(whatsappUpdates(payload, "12345")).toEqual([expect.objectContaining({ reference: message.id, status: "read" })]);
    expect(acceptsWhatsappStatus("read", "delivered")).toBe(false);
    expect(acceptsWhatsappStatus("delivered", "failed")).toBe(false);
    expect(acceptsWhatsappStatus("sent", "failed")).toBe(true);
  });

  it("sends an approved template with only the confirmation button suffix", async () => {
    for (const [key, value] of Object.entries({
      WHATSAPP_PHONE_NUMBER_ID: "12345", WHATSAPP_ACCESS_TOKEN: "fake-token", WHATSAPP_APP_SECRET: "fake-secret",
      WHATSAPP_VERIFY_TOKEN: "fake-verify", WHATSAPP_API_VERSION: "v24.0", WHATSAPP_CONFIRMATION_TEMPLATE: "sellflow_confirm",
    })) vi.stubEnv(key, value);
    const fetch = vi.fn().mockResolvedValue(Response.json({ messages: [{ id: "wamid.test" }] }));
    vi.stubGlobal("fetch", fetch);
    await expect(sendWhatsapp("+212600123456", "CONFIRMATION", "https://sellflow.example.test/confirmation#example-token")).resolves.toBe("wamid.test");
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(fetch.mock.calls[0][0]).toBe("https://graph.facebook.com/v24.0/12345/messages");
    expect(body).toMatchObject({ to: "212600123456", template: {
      name: "sellflow_confirm", components: [{ type: "button", index: "0", parameters: [{ text: "example-token" }] }],
    } });
  });
});

describe("Transporteur", () => {
  const key = "SF-CARRIER-00000000000040008000000000000000";
  const snapshot = { clientReference: key, status: "IN_TRANSIT", observedAt: new Date().toISOString(), trackingNumber: "TR-1" };
  const order = { name: "Démo", phone: "+212600123456", address: "12 rue Démo", city: "Rabat", amount: "249.00" };
  const configure = () => {
    vi.stubEnv("CARRIER_API_URL", "https://carrier.example.test/v1");
    vi.stubEnv("CARRIER_API_TOKEN", "fake-token");
    vi.stubEnv("CARRIER_WEBHOOK_SECRET", "fake-secret");
    vi.stubEnv("CARRIER_ID", "carrier-test");
  };

  it("looks up an accepted creation before creating, so a retry can recover the same parcel", async () => {
    configure();
    const fetch = vi.fn().mockResolvedValue(Response.json(snapshot));
    vi.stubGlobal("fetch", fetch);
    await expect(createShipment(key, order)).resolves.toEqual(snapshot);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0].pathname).toBe("/v1/shipments/" + key);
    expect(carrierObservation({ ...snapshot, observedAt: "2099-01-01T00:00:00.000Z" })).toBeNull();
  });

  it("binds retries to the original endpoint and carrier, independent of token rotation", () => {
    configure();
    const binding = carrierBinding();
    expect(binding).toBeTruthy();
    vi.stubEnv("CARRIER_API_TOKEN", "rotated-token");
    expect(carrierBinding()).toBe(binding);
    vi.stubEnv("CARRIER_API_URL", "https://other-carrier.example.test/v1");
    expect(carrierBinding()).not.toBe(binding);
  });

  it("uses the saved idempotency key when the parcel does not yet exist", async () => {
    configure();
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(Response.json(snapshot));
    vi.stubGlobal("fetch", fetch);
    await expect(createShipment(key, order)).resolves.toEqual(snapshot);
    expect(fetch.mock.calls[1][1]).toMatchObject({ method: "POST", headers: { "Idempotency-Key": key } });
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ clientReference: key, currency: "MAD" });
  });
});

describe("Intégrations communes", () => {
  it("authenticates the exact webhook bytes and uses stable scoped event keys", () => {
    const raw = Buffer.from('{"kind":"event"}');
    const secret = "fixture-secret";
    const hex = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
    const base64 = createHmac("sha256", secret).update(raw).digest("base64");
    expect(signatureMatches(raw, hex, secret, "hex")).toBe(true);
    expect(signatureMatches(raw, base64, secret, "base64")).toBe(true);
    expect(signatureMatches(Buffer.concat([raw, Buffer.from(" ")]), hex, secret, "hex")).toBe(false);
    expect(signatureMatches(raw, "", secret, "hex")).toBe(false);
    expect(eventKey("shopify", "store-a", "event")).not.toBe(eventKey("shopify", "store-b", "event"));
  });

  it("does not enable a configured provider for another tenant", () => {
    vi.stubEnv("SELLFLOW_V2_MODE", "live");
    vi.stubEnv("SELLFLOW_V2_COMPANY_ID", "company-a");
    vi.stubEnv("SELLFLOW_V2_STORE_ID", "store");
    vi.stubEnv("SHOPIFY_SHOP_DOMAIN", "example.myshopify.com");
    vi.stubEnv("SHOPIFY_CLIENT_ID", "fixture");
    vi.stubEnv("SHOPIFY_CLIENT_SECRET", "fixture");
    vi.stubEnv("SHOPIFY_COD_GATEWAY", "COD");
    expect(available("shopify", { companyId: "company-a", storeId: "store" })).toBe(true);
    expect(available("shopify", { companyId: "company-b", storeId: "store" })).toBe(false);
    vi.stubEnv("SELLFLOW_V2_MODE", "off");
    expect(available("shopify", { companyId: "company-a", storeId: "store" })).toBe(false);
  });
});
