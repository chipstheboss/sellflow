import { PrismaClient, type Prisma } from "@prisma/client";

const globalDatabase = globalThis as typeof globalThis & { prisma?: PrismaClient };

export const prisma = globalDatabase.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalDatabase.prisma = prisma;
}

export async function checkDatabase() {
  await prisma.$queryRaw`SELECT 1`;
}

// Call only after the server has authenticated access to the company.
export function withCompany<T>(companyId: string, callback: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('sellflow.company_id', ${companyId}, true)`;
    return callback(tx);
  });
}
