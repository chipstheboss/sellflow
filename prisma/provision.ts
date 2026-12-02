import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function provision() {
  const password = process.env.SELLFLOW_APP_PASSWORD;
  if (!password) throw new Error("SELLFLOW_APP_PASSWORD is required");

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('sellflow.provision_password', ${password}, true)`;
    await tx.$executeRaw`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'sellflow_app') THEN
          CREATE ROLE sellflow_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
        END IF;
        EXECUTE format('ALTER ROLE sellflow_app PASSWORD %L', current_setting('sellflow.provision_password'));
        GRANT sellflow_tenant TO sellflow_app;
      END;
      $$`;
  });
}

provision().catch(() => {
  console.error("Failed to provision the SellFlow tenant login.");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
