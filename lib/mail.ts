import { createTransport } from "nodemailer";

export function createMailTransport() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT);
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Valid SMTP_HOST and SMTP_PORT are required");
  }

  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  if (Boolean(user) !== Boolean(pass)) {
    throw new Error("SMTP_USER and SMTP_PASSWORD must be set together");
  }

  const defaultSecurity = port === 465 ? "tls" : user ? "starttls" : "opportunistic";
  const security = process.env.SMTP_SECURITY || defaultSecurity;
  if (security !== "tls" && security !== "starttls" && security !== "opportunistic") {
    throw new Error("SMTP_SECURITY must be tls, starttls or opportunistic");
  }
  if (user && security === "opportunistic") {
    throw new Error("SMTP authentication requires TLS or STARTTLS");
  }

  return createTransport({
    host,
    port,
    secure: security === "tls",
    requireTLS: security === "starttls",
    ...(user && pass ? { auth: { user, pass } } : {}),
    connectionTimeout: 3000,
    greetingTimeout: 3000,
    socketTimeout: 4000,
  });
}
