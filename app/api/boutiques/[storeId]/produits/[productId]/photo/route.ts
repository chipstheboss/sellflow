import { publicProductPhoto } from "@/services/storefront";

export async function GET(_request: Request, context: { params: Promise<{ storeId: string; productId: string }> }) {
  const { storeId, productId } = await context.params;
  return publicProductPhoto(storeId, productId);
}
