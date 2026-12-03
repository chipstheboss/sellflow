import { privateApi } from "@/lib/auth/api";
import { platformOverview } from "@/services/platform-overview";

export const dynamic = "force-dynamic";
export function GET(request: Request) {
  return privateApi(request, (actor) => platformOverview(actor, Object.fromEntries(new URL(request.url).searchParams)));
}
