$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$running = docker ps --filter 'name=^/sellflow-studio$' --format '{{.Names}}'
if ($running -eq 'sellflow-studio') { Write-Output 'http://localhost:5555'; return }
$pw = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$sql = @'
BEGIN;
DO $$
DECLARE t record; cols text; predicate text;
BEGIN
IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='sellflow_studio') THEN
 CREATE ROLE sellflow_studio LOGIN;
END IF;
CREATE SCHEMA IF NOT EXISTS sellflow_studio;
REVOKE ALL ON SCHEMA sellflow_studio FROM PUBLIC;
GRANT USAGE ON SCHEMA sellflow_studio TO sellflow_studio;
FOR t IN SELECT table_name AS n, bool_or(column_name='orderId') AS child FROM information_schema.columns WHERE table_schema='public' AND table_name IN (SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations') GROUP BY table_name LOOP
 SELECT string_agg(CASE WHEN column_name IN ('passwordHash','codeHash','tokenHash','sessionToken') THEN format('%L::text AS %I','[masque]',column_name)
 WHEN column_name IN ('access_token','refresh_token','id_token','session_state','driverLocationSession','checkoutFingerprint','payload','driverLatitude','driverLongitude') THEN format('NULL::%s AS %I',data_type,column_name)
 ELSE quote_ident(column_name) END,', ' ORDER BY ordinal_position) INTO cols FROM information_schema.columns WHERE table_schema='public' AND table_name=t.n;
 predicate := '';
 IF to_regclass('sellflow_archive.orders') IS NOT NULL THEN
 IF t.n='Order' OR t.child THEN predicate := format(' WHERE NOT EXISTS (SELECT 1 FROM sellflow_archive.orders a WHERE a.id=x.%I)',CASE WHEN t.n='Order' THEN 'id' ELSE 'orderId' END);
 ELSIF t.n='Customer' THEN predicate := ' WHERE NOT EXISTS (SELECT 1 FROM sellflow_archive.orders a WHERE a."customerId"=x.id) OR EXISTS (SELECT 1 FROM public."Order" o WHERE o."customerId"=x.id AND NOT EXISTS (SELECT 1 FROM sellflow_archive.orders a WHERE a.id=o.id))';
 ELSIF t.n='Carrier' THEN predicate := ' WHERE id NOT LIKE ''%-bi-carrier-%'' AND id <> ''cmx7tqei2000uyt5f5qwz156w''';
 END IF;
 END IF;
 EXECUTE format('CREATE OR REPLACE VIEW sellflow_studio.%I AS SELECT %s FROM public.%I x%s',t.n,cols,t.n,predicate);
 EXECUTE format('GRANT SELECT ON sellflow_studio.%I TO sellflow_studio',t.n);
END LOOP;
END $$;
ALTER ROLE sellflow_studio SET default_transaction_read_only=on;
ALTER ROLE sellflow_studio PASSWORD '__PW__';
COMMIT;
'@
$sql.Replace('__PW__',$pw) | docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U sellflow -d sellflow
if ($LASTEXITCODE) { throw 'Studio SQL' }
$env:DATABASE_URL = "postgresql://sellflow_studio:$pw@postgres:5432/sellflow?schema=sellflow_studio"
try {
 docker run --rm -d --name sellflow-studio --network sellflow_default -p 127.0.0.1:5555:5555 -e DATABASE_URL -e PRISMA_QUERY_ENGINE_LIBRARY=/app/node_modules/@prisma/engines/libquery_engine-debian-openssl-3.0.x.so.node sellflow-web node_modules/.bin/prisma studio --hostname 0.0.0.0 --port 5555 --browser none
 if ($LASTEXITCODE) { throw 'Studio Docker' }
} finally { Remove-Item Env:DATABASE_URL }
Write-Output 'http://localhost:5555'
