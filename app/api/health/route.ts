import { NextResponse } from "next/server";
import { createMailTransport } from "@/lib/mail";
import { checkRedis } from "@/lib/redis";
import { checkDatabase } from "@/repositories/database";
import { inspectHealth } from "@/services/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const health = await inspectHealth({
    postgres: checkDatabase,
    redis: checkRedis,
    smtp: () => createMailTransport().verify(),
  });

  return NextResponse.json(health, {
    status: health.healthy ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
