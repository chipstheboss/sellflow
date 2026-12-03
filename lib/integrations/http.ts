import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function list(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }

export function signatureMatches(raw: Buffer, actual: string, secret: string, format: "base64" | "hex") {
  const hash = createHmac("sha256", secret).update(raw).digest(format);
  const expected = Buffer.from(format === "hex" ? "sha256=" + hash : hash);
  const claimed = Buffer.from(actual);
  return expected.length === claimed.length && timingSafeEqual(expected, claimed);
}

export function eventKey(provider: string, ...parts: string[]) {
  return provider + ":" + createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

export function externalId(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_:/=.+-]{1,200}$/.test(value) ? value : null;
}

export function eventDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(+date) && +date <= Date.now() + 300000 ? date.toISOString() : null;
}

export async function limitedBody(request: Request, limit = 512 * 1024) {
  if (Number(request.headers.get("content-length")) > limit) return null;
  const stream = request.body?.getReader();
  if (!stream) return null;
  const parts: Buffer[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await stream.read();
    if (done) return Buffer.concat(parts, length);
    length += value.byteLength;
    if (length > limit) {
      await stream.cancel();
      return null;
    }
    parts.push(Buffer.from(value));
  }
}

export class ProviderError extends Error {
  constructor(readonly code: string, readonly retryable: boolean) { super(code); }
}

export function providerFetch(url: URL | string, init?: RequestInit) {
  return fetch(url, { ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
}

export function checkProvider(response: Response) {
  if (!response.ok) {
    const retry = response.status === 429 || response.status >= 500;
    throw new ProviderError(retry ? "PROVIDER_UNAVAILABLE" : "PROVIDER_REJECTED", retry);
  }
}
