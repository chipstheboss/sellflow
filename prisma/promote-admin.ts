import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function promote() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error("Indiquez l’adresse Google d’un compte SellFlow existant.");
  const result = await db.user.updateMany({
    where: { email, emailVerified: { not: null }, accounts: { some: { provider: "google" } } },
    data: { isPlatformAdmin: true },
  });
  if (result.count !== 1) throw new Error("Connectez ce compte Google à SellFlow avant de l’autoriser.");
  console.log("Administrateur de la plateforme activé.");
}

promote().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Action impossible.");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
