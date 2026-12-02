import { privateApi, readJson } from "@/lib/auth/api";
import { acceptInvitation } from "@/services/accounts";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return privateApi(request, async (actor) => {
    const body = await readJson(request);
    return acceptInvitation(actor, body.token);
  });
}
