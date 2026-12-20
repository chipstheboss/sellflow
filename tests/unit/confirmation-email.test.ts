import { describe, expect, it } from "vitest";
import { confirmationEmailContent } from "../../lib/confirmation/messages";

describe("confirmation email", () => {
  it("identifies the order and keeps the local link intact", () => {
    const link = "http://localhost:3000/confirmation#example";
    const mail = confirmationEmailContent("Atlas Évasion", "SF-0000ABCD1234", "89.00", link);
    expect(mail.subject).toContain("ABCD1234");
    expect(mail.text).toContain("89.00 MAD");
    expect(mail.text).toContain("SF-0000ABCD1234");
    expect(mail.text).toContain("PC");
    expect(mail.text.split(link)).toHaveLength(2);
  });

  it("keeps header values on one line and omits PC instructions for public sites", () => {
    const mail = confirmationEmailContent("Atlas\r\nÉvasion", "SF-ABCD1234", "89.00", "https://example.org/confirmation#example");
    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.text).not.toContain("PC");
  });
});
