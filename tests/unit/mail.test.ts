import { createTransport } from "nodemailer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMailTransport } from "../../lib/mail";

vi.mock("nodemailer", () => ({ createTransport: vi.fn() }));

describe("SMTP transport", () => {
  beforeEach(() => {
    vi.stubEnv("SMTP_HOST", "mailpit");
    vi.stubEnv("SMTP_PORT", "1025");
    vi.stubEnv("SMTP_SECURITY", "");
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_PASSWORD", "");
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("connects to local Mailpit without credentials or required encryption", () => {
    createMailTransport();

    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "mailpit", port: 1025, secure: false, requireTLS: false,
    }));
    expect(vi.mocked(createTransport).mock.calls[0][0]).not.toHaveProperty("auth");
  });

  it.each([
    ["587", false, true],
    ["465", true, false],
  ])("uses encrypted SMTP authentication by default on port %s", (port, secure, requireTLS) => {
    vi.stubEnv("SMTP_HOST", "smtp.example.test");
    vi.stubEnv("SMTP_PORT", port);
    vi.stubEnv("SMTP_USER", "user");
    vi.stubEnv("SMTP_PASSWORD", "test-password");

    createMailTransport();

    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "smtp.example.test", port: Number(port), secure, requireTLS,
      auth: { user: "user", pass: "test-password" },
    }));
  });

  it("honors an explicit TLS configuration on a custom port", () => {
    vi.stubEnv("SMTP_PORT", "2465");
    vi.stubEnv("SMTP_SECURITY", "tls");

    createMailTransport();

    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
      port: 2465, secure: true, requireTLS: false,
    }));
  });

  it("rejects incomplete credentials", () => {
    vi.stubEnv("SMTP_USER", "user");

    expect(() => createMailTransport()).toThrow("must be set together");
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("rejects authentication without required encryption", () => {
    vi.stubEnv("SMTP_USER", "user");
    vi.stubEnv("SMTP_PASSWORD", "test-password");
    vi.stubEnv("SMTP_SECURITY", "opportunistic");

    expect(() => createMailTransport()).toThrow("requires TLS or STARTTLS");
    expect(createTransport).not.toHaveBeenCalled();
  });
});
