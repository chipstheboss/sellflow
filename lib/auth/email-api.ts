import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { AccessError, type Actor } from "./access";
import { sessionCookie, sessionMaxAge } from "./options";
import { safeNextPath } from "./paths";
import { readJson } from "./api";
import { identityDb } from "@/repositories/identity";
import { emailAccountDestination } from "@/services/email-accounts";

const headers = { "Cache-Control": "no-store" };

export async function emailAuthApi(request: Request, action: (body: Record<string, unknown>) => Promise<NextResponse | object>) {
  try {
    if (!process.env.NEXTAUTH_SECRET || !process.env.NEXTAUTH_URL) throw new AccessError(502, "Connexion temporairement indisponible.");
    if (request.headers.get("origin") !== new URL(process.env.NEXTAUTH_URL).origin) throw new AccessError(403, "Origine non autorisée.");
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json" || Number(request.headers.get("content-length")) > 8192) {
      throw new AccessError(400, "Une demande JSON valide est requise.");
    }
    const result = await action(await readJson(request));
    return result instanceof NextResponse ? result : NextResponse.json(result, { headers });
  } catch (error) {
    if (error instanceof AccessError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    console.error("SellFlow: email authentication failed");
    return NextResponse.json({ error: "Une erreur interne est survenue." }, { status: 500, headers });
  }
}

export async function createEmailSession(actor: Actor, next: unknown) {
  const path = await emailAccountDestination(actor, safeNextPath(typeof next === "string" ? next : undefined));
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + sessionMaxAge * 1000);
  await identityDb().session.create({ data: { userId: actor.id, sessionToken: token, expires } });
  const response = NextResponse.json({ path }, { headers });
  const { name, options } = sessionCookie();
  response.cookies.set(name, token, { ...options, expires });
  return response;
}
