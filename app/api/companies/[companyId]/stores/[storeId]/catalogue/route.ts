import { AccessError } from "@/lib/auth/access";
import { privateApi, readJson } from "@/lib/auth/api";
import { saveProduct, setPublication } from "@/services/storefront";

type Context = { params: Promise<{ companyId: string; storeId: string }> };

export function POST(request: Request, context: Context) {
  return privateApi(request, async (actor) => {
    const { companyId, storeId } = await context.params;
    return saveProduct(actor, companyId, storeId, await readJson(request));
  });
}

export function PATCH(request: Request, context: Context) {
  return privateApi(request, async (actor) => {
    const { companyId, storeId } = await context.params;
    const body = await readJson(request);
    if ("published" in body) return setPublication(actor, companyId, storeId, body.published);
    if (typeof body.productId !== "string" || !body.productId) throw new AccessError(400, "Produit invalide.");
    return saveProduct(actor, companyId, storeId, body, body.productId);
  });
}
