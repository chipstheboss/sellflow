import { describe, expect, it } from "vitest";
import { defaultTemplateBodies, withConfirmationOrderDetails } from "../../lib/management/config";
import { digest, issueProof, newToken, tokenPattern, validProof } from "../../lib/confirmation/security";

describe("confirmation email templates", () => {
  it("includes the boutique and reference when both are absent", () => {
    const body = "Bonjour, confirmez en suivant ce lien : {{confirmationLink}}";
    expect(withConfirmationOrderDetails(body)).toBe(
      body + "\n\nBoutique : {{storeName}}\nRéférence : {{reference}}",
    );
  });

  it("adds only the missing detail when one is already in the template", () => {
    const body = "Votre commande auprès de {{ storeName }} : {{confirmationLink}}";
    expect(withConfirmationOrderDetails(body)).toBe(body + "\n\nRéférence : {{reference}}");
  });

  it("preserves the default body with both details", () => {
    expect(withConfirmationOrderDetails(defaultTemplateBodies.CONFIRMATION))
      .toBe(defaultTemplateBodies.CONFIRMATION);
  });
});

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
