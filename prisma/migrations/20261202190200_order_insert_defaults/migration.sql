BEGIN;

-- Prisma includes schema defaults in its INSERT column list. Accept them but
-- initialize the ledger at zero in PostgreSQL, regardless of the supplied value.
GRANT INSERT ON public."Order" TO sellflow_tenant;

CREATE OR REPLACE FUNCTION public.sellflow_sync_cod_status() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW."paidOutAmount" := 0;
  END IF;

  NEW."codStatus" := CASE
    WHEN NEW."collectedAmount" IS NULL THEN 'NOT_COLLECTED'::public."CodStatus"
    WHEN NEW."paidOutAmount" = 0 THEN 'COLLECTED'::public."CodStatus"
    WHEN NEW."paidOutAmount" = NEW."collectedAmount" THEN 'PAID_OUT'::public."CodStatus"
    ELSE 'PARTIALLY_PAID_OUT'::public."CodStatus"
  END;
  RETURN NEW;
END;
$$;

COMMIT;
