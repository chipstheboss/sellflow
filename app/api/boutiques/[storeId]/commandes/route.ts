import { privateApi, readJson } from "@/lib/auth/api";
import { checkout } from "@/services/storefront";

export function POST(request: Request, context: { params: Promise<{ storeId: string }> }) {
  return privateApi(request, async (actor) => checkout(actor, (await context.params).storeId, await readJson(request)));
}
