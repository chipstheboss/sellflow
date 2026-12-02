import { privateApi } from "@/lib/auth/api";
import { platformCompanies } from "@/services/accounts";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return privateApi(request, (actor) => platformCompanies(actor));
}
