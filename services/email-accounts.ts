import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import type { EmailRegistration } from "@prisma/client";
import { AccessError, landingPath, type Actor } from "@/lib/auth/access";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createMailTransport } from "@/lib/mail";
import { identityDb } from "@/repositories/identity";

const codeLifetime = 10 * 60_000;
const resendDelay = 60_000;
const maxAttempts = 5;
const invalidCode = "Code invalide ou expiré. Demandez un nouveau code.";
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

function address(value: unknown) {
  if (typeof value !== "string" || value.length > 254 || !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(value.trim())) {
    throw new AccessError(400, "Saisissez une adresse e-mail valide.");
  }
  return value.trim().toLowerCase();
}

function challengeId(value: unknown) {
  if (typeof value !== "string" || !idPattern.test(value)) throw new AccessError(400, invalidCode);
  return value;
}

function digestCode(id: string, code: string) {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new AccessError(502, "L’inscription par e-mail est temporairement indisponible.");
  return createHmac("sha256", secret).update(`registration:${id}:${code}`).digest("hex");
}

async function limit(scope: string, max: number) {
  const key = "email-auth:" + createHash("sha256").update(scope).digest("hex");
  const [{ allowed }] = await identityDb().$queryRaw<{ allowed: boolean }[]>`
    SELECT public.sellflow_confirmation_limit(${key}, ${max}::int) AS allowed`;
  if (!allowed) throw new AccessError(429, "Trop de demandes. Réessayez dans une minute.");
}

function nextCode(id: string) {
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const sentAt = new Date();
  return { code, codeHash: digestCode(id, code), sentAt, expiresAt: new Date(sentAt.getTime() + codeLifetime) };
}

async function sendCode(email: string, code: string) {
  try {
    await createMailTransport().sendMail({
      from: process.env.SMTP_FROM || "SellFlow <inscription@sellflow.example.test>",
      to: email,
      subject: "Votre code de vérification SellFlow",
      text: `Votre code SellFlow est ${code}. Il est valable 10 minutes. Saisissez-le uniquement sur l’écran d’inscription que vous avez ouvert.`,
    });
  } catch {
    throw new AccessError(502, "L’e-mail n’a pas pu être envoyé. Réessayez dans une minute.");
  }
}

export async function startEmailRegistration(body: Record<string, unknown>) {
  const email = address(body.email);
  const { name, password, role } = body;
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100 || /[\u0000-\u001f]/.test(name)) {
    throw new AccessError(400, "Saisissez un nom de 2 à 100 caractères.");
  }
  if (typeof password !== "string" || password.length < 15 || password.length > 128) {
    throw new AccessError(400, "Créez un mot de passe SellFlow de 15 à 128 caractères.");
  }
  if (role !== "CLIENT" && role !== "SELLER" && role !== "DRIVER") throw new AccessError(400, "Choisissez un profil.");

  await limit("register", 36);
  await limit("register:" + email, 4);
  const db = identityDb();
  const id = randomUUID();
  const passwordHash = await hashPassword(password);
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return { challengeId: id };

  const { code, codeHash, sentAt, expiresAt } = nextCode(id);
  await db.emailRegistration.deleteMany({ where: { expiresAt: { lt: new Date(sentAt.getTime() - 24 * 3600_000) } } });
  const written = await db.$executeRaw`
    INSERT INTO public."EmailRegistration" AS pending (email, id, name, role, "passwordHash", "codeHash", attempts, "expiresAt", "sentAt")
    VALUES (${email}, ${id}::uuid, ${name.trim()}, ${role}::public."RegistrationRole", ${passwordHash}, ${codeHash}, 0, ${expiresAt}, ${sentAt})
    ON CONFLICT (email) DO UPDATE SET
      id = EXCLUDED.id, name = EXCLUDED.name, role = EXCLUDED.role, "passwordHash" = EXCLUDED."passwordHash",
      "codeHash" = EXCLUDED."codeHash", attempts = 0, "expiresAt" = EXCLUDED."expiresAt", "sentAt" = EXCLUDED."sentAt"
    WHERE pending."sentAt" <= ${new Date(sentAt.getTime() - resendDelay)}`;
  if (!written) throw new AccessError(429, "Un code vient d’être demandé. Réessayez dans une minute.");
  await sendCode(email, code);
  return { challengeId: id };
}

export async function resendRegistrationCode(value: unknown) {
  const id = challengeId(value);
  await limit("resend", 36);
  await limit("resend:" + id, 4);
  const db = identityDb();
  const pending = await db.emailRegistration.findUnique({ where: { id }, select: { email: true } });
  if (!pending) return { challengeId: id };
  const { code, codeHash, sentAt, expiresAt } = nextCode(id);
  const written = await db.emailRegistration.updateMany({
    where: { id, sentAt: { lte: new Date(sentAt.getTime() - resendDelay) }, expiresAt: { gt: new Date(sentAt.getTime() - 3600_000) } },
    data: { codeHash, sentAt, expiresAt, attempts: 0 },
  });
  if (!written.count) throw new AccessError(429, "Patientez une minute ou recommencez votre inscription.");
  await sendCode(pending.email, code);
  return { challengeId: id };
}

export async function verifyEmailRegistration(body: Record<string, unknown>) {
  const id = challengeId(body.challengeId);
  if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) throw new AccessError(400, invalidCode);
  await limit("verify", 90);
  await limit("verify:" + id, 12);
  const attempt = digestCode(id, body.code);
  const user = await identityDb().$transaction(async (tx) => {
    const [pending] = await tx.$queryRaw<EmailRegistration[]>`
      SELECT * FROM public."EmailRegistration" WHERE id = ${id}::uuid FOR UPDATE`;
    if (!pending || pending.expiresAt <= new Date() || pending.attempts >= maxAttempts) return null;
    if (!timingSafeEqual(Buffer.from(pending.codeHash, "hex"), Buffer.from(attempt, "hex"))) {
      await tx.emailRegistration.update({ where: { id }, data: { attempts: { increment: 1 } } });
      return null;
    }
    const [created] = await tx.$queryRaw<Actor[]>`
      INSERT INTO public."User" (id, name, email, "emailVerified", "registrationRole", "updatedAt")
      VALUES (${randomUUID()}, ${pending.name}, ${pending.email}, CURRENT_TIMESTAMP, ${pending.role}::public."RegistrationRole", CURRENT_TIMESTAMP)
      ON CONFLICT (email) DO NOTHING
      RETURNING id, name, email, "emailVerified", "registrationRole", "isPlatformAdmin"`;
    await tx.emailRegistration.delete({ where: { id } });
    if (created) await tx.emailCredential.create({ data: { userId: created.id, passwordHash: pending.passwordHash } });
    return created;
  });
  if (!user) throw new AccessError(400, invalidCode);
  return user;
}

export async function emailPasswordSignIn(body: Record<string, unknown>) {
  const email = address(body.email);
  const { password } = body;
  if (typeof password !== "string" || password.length === 0 || password.length > 128) {
    throw new AccessError(401, "Adresse e-mail ou mot de passe incorrect.");
  }
  await limit("login", 75);
  await limit("login:" + email, 7);
  const user = await identityDb().user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, emailVerified: true, registrationRole: true, isPlatformAdmin: true,
      emailCredential: { select: { passwordHash: true } } },
  });
  const valid = await verifyPassword(password, user?.emailCredential?.passwordHash);
  if (!valid || !user?.emailVerified || user.isPlatformAdmin) throw new AccessError(401, "Adresse e-mail ou mot de passe incorrect.");
  return user;
}

export async function emailAccountDestination(actor: Actor, next: string) {
  if (next !== "/accueil") return next;
  return landingPath(actor);
}

