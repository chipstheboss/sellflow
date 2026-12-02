import { describe, expect, it } from "vitest";
import { digest, issueProof, newToken, tokenPattern, validProof } from "../../lib/confirmation/security";

describe("confirmation links", () => {
  it("generates a distinct 32-byte token and a fixed-length hash", () => {
    const token = newToken();
    expect(token).toMatch(tokenPattern);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(newToken()).not.toBe(token);
    expect(digest(token)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("binds a short-lived proof to the exact decision and token", () => {
    const now = 1_700_000_000_000;
    const hash = digest(newToken());
    const proof = issueProof("test-key", hash, "CONFIRMED", now);
    expect(validProof("test-key", hash, "CONFIRMED", proof, now)).toBe(true);
    expect(validProof("test-key", hash, "CANCELLED", proof, now)).toBe(false);
    expect(validProof("test-key", digest(newToken()), "CONFIRMED", proof, now)).toBe(false);
    expect(validProof("wrong-key", hash, "CONFIRMED", proof, now)).toBe(false);
    expect(validProof("test-key", hash, "CONFIRMED", proof, now + 300_000)).toBe(false);
  });
});
