import { privateApi } from "@/lib/auth/api";
import { privateProductPhoto } from "@/services/storefront";

type Context = { params: Promise<{ companyId: string; storeId: string; productId: string }> };

export function GET(request: Request, context: Context) {
  return privateApi(request, async (actor) => {
    const { companyId, storeId, productId } = await context.params;
    return privateProductPhoto(actor, companyId, storeId, productId);
  });
}
