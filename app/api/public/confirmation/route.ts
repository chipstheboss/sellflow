import { NextResponse } from "next/server";
import { AccessError } from "@/lib/auth/access";
import { decisionValue, digest, tokenPattern } from "@/lib/confirmation/security";
import { prisma } from "@/repositories/database";
import { chooseConfirmation, confirmationPreview, finishConfirmation } from "@/services/public-confirmation";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" };

async function allowed(bucket: string, limit: number) {
  const [result] = await prisma.$queryRaw<{ allowed: boolean }[]>`
    SELECT public.sellflow_confirmation_limit(${bucket}, ${limit}::integer) AS allowed`;
  return result?.allowed;
}

function limitReached() {
  return NextResponse.json({ error: "Trop de tentatives. Réessayez dans une minute." }, { status: 429, headers: { ...headers, "Retry-After": "60" } });
}

export async function POST(request: Request) {
  try {
    const origin = new URL(process.env.NEXTAUTH_URL || request.url).origin;
    const suppliedOrigin = request.headers.get("origin");
    const sameSiteOpaqueOrigin = suppliedOrigin === "null" && request.headers.get("sec-fetch-site") === "same-origin";
    if (suppliedOrigin !== origin && !sameSiteOpaqueOrigin) throw new AccessError(403, "Origine non autorisée.");
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
      throw new AccessError(400, "Requête de confirmation invalide.");
    }
    const address = process.env.CONFIRMATION_TRUST_PROXY === "true"
      ? request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim().slice(0, 128) || "direct"
      : "direct";
    if (!await allowed(`source:${digest(address)}`, 180)) return limitReached();

    if (Number(request.headers.get("content-length")) > 2048) throw new AccessError(400, "Requête trop longue.");
    let body: Record<string, unknown>;
    try {
      const text = await request.text();
      if (text.length > 2048) throw new Error();
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
      body = parsed as Record<string, unknown>;
    } catch {
      throw new AccessError(400, "Requête de confirmation invalide.");
    }
    if (typeof body.token !== "string" || !tokenPattern.test(body.token)) {
      throw new AccessError(404, "Ce lien est invalide ou a expiré.");
    }
    if (!await allowed(`token:${digest(body.token)}`, 24)) return limitReached();

    let result: unknown;
    if (body.action === "preview") result = await confirmationPreview(body.token);
    else if (body.action === "choose" && decisionValue(body.decision)) result = await chooseConfirmation(body.token, body.decision);
    else if (body.action === "commit" && decisionValue(body.decision)) result = await finishConfirmation(body.token, body.decision, body.proof);
    else throw new AccessError(400, "Étape ou décision invalide.");
    return NextResponse.json(result, { headers });
  } catch (error) {
    if (error instanceof AccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers });
    }
    console.error("SellFlow: public confirmation request failed");
    return NextResponse.json({ error: "Confirmation temporairement indisponible." }, { status: 503, headers });
  }
}
