import { AccessError } from "@/lib/auth/access";
import { createEmailSession, emailAuthApi } from "@/lib/auth/email-api";
import { resendRegistrationCode, startEmailRegistration, verifyEmailRegistration } from "@/services/email-accounts";

export function POST(request: Request) {
  return emailAuthApi(request, async (body) => {
    if (body.action === "start") return startEmailRegistration(body);
    if (body.action === "resend") return resendRegistrationCode(body.challengeId);
    if (body.action === "verify") return createEmailSession(await verifyEmailRegistration(body), body.next);
    throw new AccessError(400, "Action d’inscription invalide.");
  });
}
