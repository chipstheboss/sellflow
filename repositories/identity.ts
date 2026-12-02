import { PrismaClient } from "@prisma/client";
import type { Adapter, AdapterAccount, AdapterUser } from "next-auth/adapters";
import { randomUUID } from "node:crypto";

const globalAuth = globalThis as typeof globalThis & { sellflowIdentity?: PrismaClient };

export function identityDb() {
  const datasourceUrl = process.env.AUTH_DATABASE_URL;
  if (!datasourceUrl) throw new Error("AUTH_DATABASE_URL is required");
  globalAuth.sellflowIdentity ??= new PrismaClient({ datasourceUrl });
  return globalAuth.sellflowIdentity;
}

export const identityAdapter: Adapter = {
  async createUser({ name, email, image }: Omit<AdapterUser, "id">) {
    const rows = await identityDb().$queryRaw<{
      id: string; name: string | null; email: string; image: string | null; emailVerified: Date;
    }[]>`
      INSERT INTO public."User" (id, name, email, image, "emailVerified", "updatedAt")
      VALUES (${randomUUID()}, ${name ?? null}, ${email.toLowerCase()}, ${image ?? null}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      RETURNING id, name, email, image, "emailVerified"`;
    return rows[0];
  },
  async getUser(id) {
    const user = await identityDb().user.findUnique({ where: { id } });
    return user?.email ? { ...user, email: user.email } : null;
  },
  async getUserByEmail(email) {
    const user = await identityDb().user.findUnique({ where: { email: email.toLowerCase() } });
    return user?.email ? { ...user, email: user.email } : null;
  },
  async getUserByAccount({ provider, providerAccountId }) {
    const account = await identityDb().account.findUnique({
      where: { provider_providerAccountId: { provider, providerAccountId } },
      include: { user: true },
    });
    const user = account?.user;
    return user?.email ? { ...user, email: user.email } : null;
  },
  async updateUser({ id, name, image, email }) {
    const user = await identityDb().user.update({
      where: { id },
      data: { name, image, email: email?.toLowerCase() },
    });
    if (!user.email) throw new Error("A verified Google email is required");
    return { ...user, email: user.email };
  },
  async linkAccount({ provider, providerAccountId, userId, type }: AdapterAccount) {
    await identityDb().account.create({ data: { provider, providerAccountId, userId, type } });
  },
  createSession: (data) => identityDb().session.create({ data }),
  async getSessionAndUser(sessionToken) {
    const record = await identityDb().session.findUnique({ where: { sessionToken }, include: { user: true } });
    if (!record?.user.email) return null;
    const { user, ...session } = record;
    return { session, user: { ...user, email: record.user.email } };
  },
  updateSession: ({ sessionToken, expires }) =>
    identityDb().session.update({ where: { sessionToken }, data: { expires } }),
  async deleteSession(sessionToken) {
    await identityDb().session.deleteMany({ where: { sessionToken } });
  },
};
