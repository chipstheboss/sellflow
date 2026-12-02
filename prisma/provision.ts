import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function provision() {
  const password = process.env.SELLFLOW_APP_PASSWORD;
  const authPassword = process.env.SELLFLOW_AUTH_PASSWORD;
  const dispatchPassword = process.env.SELLFLOW_DISPATCH_PASSWORD;
  if (!password || !authPassword || !dispatchPassword) throw new Error("Database login passwords are required");

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('sellflow.provision_password', ${password}, true)`;
    await tx.$queryRaw`SELECT set_config('sellflow.auth_password', ${authPassword}, true)`;
    await tx.$queryRaw`SELECT set_config('sellflow.dispatch_password', ${dispatchPassword}, true)`;
    await tx.$executeRaw`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'sellflow_app') THEN
          CREATE ROLE sellflow_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
        END IF;
        EXECUTE format('ALTER ROLE sellflow_app PASSWORD %L', current_setting('sellflow.provision_password'));
        GRANT sellflow_tenant TO sellflow_app;
        EXECUTE format('ALTER ROLE sellflow_auth PASSWORD %L', current_setting('sellflow.auth_password'));
        EXECUTE format('ALTER ROLE sellflow_dispatcher PASSWORD %L', current_setting('sellflow.dispatch_password'));
      END;
      $$`;
  });
}

provision().catch(() => {
  console.error("Failed to provision the SellFlow tenant login.");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
