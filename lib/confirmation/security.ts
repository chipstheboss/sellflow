import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
export type Decision = "CONFIRMED" | "CANCELLED";

export function newToken() {
  return randomBytes(32).toString("base64url");
}

export const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export function decisionValue(value: unknown): value is Decision {
  return value === "CONFIRMED" || value === "CANCELLED";
}

function signature(secret: string, hash: string, choice: Decision, expiry: number) {
  return createHmac("sha256", secret).update(`sellflow-confirmation-v1\n${hash}\n${choice}\n${expiry}`).digest("base64url");
}

export function issueProof(secret: string, hash: string, choice: Decision, now = Date.now()) {
  const expiry = now + 5 * 60 * 1000;
  return `${expiry}.${signature(secret, hash, choice, expiry)}`;
}

export function validProof(secret: string, hash: string, choice: Decision, proof: unknown, now = Date.now()) {
  if (typeof proof !== "string" || !/^\d{13}\.[A-Za-z0-9_-]{43}$/.test(proof)) return false;
  const [time, mac] = proof.split(".");
  const expiry = Number(time);
  if (expiry <= now || expiry > now + 5 * 60 * 1000) return false;
  return timingSafeEqual(Buffer.from(mac), Buffer.from(signature(secret, hash, choice, expiry)));
}
