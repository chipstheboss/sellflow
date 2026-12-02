import { createTransport } from "nodemailer";

export function createMailTransport() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT);
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Valid SMTP_HOST and SMTP_PORT are required");
  }

  return createTransport({
    host,
    port,
    secure: false,
    connectionTimeout: 3000,
    greetingTimeout: 3000,
    socketTimeout: 4000,
  });
}
