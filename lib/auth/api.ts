import { NextResponse } from "next/server";
import { AccessError, requireActor, type Actor } from "./access";

export async function privateApi(request: Request, action: (actor: Actor) => Promise<unknown>) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const actor = await requireActor();
    if (!["GET", "HEAD"].includes(request.method)) {
      let origin: string;
      try {
        origin = new URL(process.env.NEXTAUTH_URL || request.url).origin;
      } catch {
        throw new AccessError(403, "Origine non autorisée.");
      }
      if (request.headers.get("origin") !== origin) throw new AccessError(403, "Origine non autorisée.");
      if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
        throw new AccessError(400, "Un document JSON est requis.");
      }
    }
    const result = await action(actor);
    if (result instanceof Response) {
      result.headers.set("Cache-Control", "no-store");
      return result;
    }
    return NextResponse.json(result, { headers });
  } catch (error) {
    if (error instanceof AccessError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    console.error("SellFlow: private request failed");
    return NextResponse.json({ error: "Une erreur interne est survenue." }, { status: 500, headers });
  }
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await request.json();
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // Reject malformed JSON consistently with an invalid document.
  }
  throw new AccessError(400, "Document JSON invalide.");
}
