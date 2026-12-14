import { publicStoreLogo } from "@/services/storefront";

export async function GET(_request: Request, context: { params: Promise<{ storeId: string }> }) {
  return publicStoreLogo((await context.params).storeId);
}
