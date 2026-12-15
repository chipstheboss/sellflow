import { createEmailSession, emailAuthApi } from "@/lib/auth/email-api";
import { emailPasswordSignIn } from "@/services/email-accounts";

export function POST(request: Request) {
  return emailAuthApi(request, async (body) => createEmailSession(await emailPasswordSignIn(body), body.next));
}
