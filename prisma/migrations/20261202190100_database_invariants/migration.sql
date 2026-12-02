BEGIN;

ALTER TABLE "Store" ADD CONSTRAINT "Store_confirmation_settings_check"
  CHECK ("confirmationTtlMinutes" > 0 AND "reminderDelayMinutes" > 0
    AND "takeoverDelayMinutes" > "reminderDelayMinutes"
    AND cardinality("confirmationChannels") > 0);

ALTER TABLE "Order" ADD CONSTRAINT "Order_amounts_check"
  CHECK ("codAmount" > 0 AND "paidOutAmount" >= 0
    AND "paidOutAmount" <= COALESCE("collectedAmount", 0)
    AND (("collectedAmount" IS NULL AND "collectedAt" IS NULL)
      OR ("collectedAmount" IS NOT NULL AND "collectedAmount" > 0
        AND "collectedAt" IS NOT NULL AND "deliveryStatus" = 'DELIVERED'))),
  ADD CONSTRAINT "Order_required_fields_check"
  CHECK (btrim("shippingAddress") <> '' AND btrim("shippingCity") <> '' AND btrim("reference") <> '');

ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_amounts_check"
  CHECK ("quantity" > 0 AND "unitPrice" >= 0 AND btrim("label") <> '');

ALTER TABLE "Payout" ADD CONSTRAINT "Payout_positive_amount_check"
  CHECK ("amount" > 0 AND btrim("reference") <> '');

ALTER TABLE "ImportRow" ADD CONSTRAINT "ImportRow_number_and_accepted_order_check"
  CHECK ("rowNumber" > 0 AND ("status" <> 'ACCEPTED' OR "orderId" IS NOT NULL));

ALTER TABLE "AutomationRule" ADD CONSTRAINT "AutomationRule_delay_check"
  CHECK ("delayMinutes" >= 0);

ALTER TABLE "BackgroundJob" ADD CONSTRAINT "BackgroundJob_target_and_attempts_check"
  CHECK ("attempts" >= 0 AND "maxAttempts" > 0 AND "attempts" <= "maxAttempts"
    AND (("type" = 'IMPORT_CSV' AND "importBatchId" IS NOT NULL AND "orderId" IS NULL)
      OR ("type" <> 'IMPORT_CSV' AND "orderId" IS NOT NULL AND "importBatchId" IS NULL)));

ALTER TABLE "ConfirmationToken" ADD CONSTRAINT "ConfirmationToken_hash_and_dates_check"
  CHECK ("tokenHash" ~ '^[0-9a-f]{64}$' AND "expiresAt" > "createdAt"
    AND ("consumedAt" IS NULL OR ("consumedAt" >= "createdAt" AND "consumedAt" < "expiresAt")));

ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_hash_and_dates_check"
  CHECK ("tokenHash" ~ '^[0-9a-f]{64}$' AND "expiresAt" > "createdAt"
    AND ("acceptedAt" IS NULL OR ("acceptedAt" >= "createdAt" AND "acceptedAt" < "expiresAt")));

-- Prisma cannot express partial unique indexes. The partial index enforces one logical automatic
-- reminder per channel independently of job IDs.
CREATE UNIQUE INDEX "MessageLog_one_reminder_per_channel"
  ON "MessageLog" ("companyId", "orderId", "channel") WHERE "kind" = 'REMINDER';

CREATE FUNCTION public.sellflow_sync_cod_status() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  NEW."codStatus" := CASE
    WHEN NEW."collectedAmount" IS NULL THEN 'NOT_COLLECTED'::public."CodStatus"
    WHEN NEW."paidOutAmount" = 0 THEN 'COLLECTED'::public."CodStatus"
    WHEN NEW."paidOutAmount" = NEW."collectedAmount" THEN 'PAID_OUT'::public."CodStatus"
    ELSE 'PARTIALLY_PAID_OUT'::public."CodStatus"
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Order_derive_cod_status"
BEFORE INSERT OR UPDATE OF "collectedAmount", "paidOutAmount", "codStatus" ON public."Order"
FOR EACH ROW EXECUTE FUNCTION public.sellflow_sync_cod_status();

-- The conditional UPDATE serializes concurrent payouts on the order row and
-- PostgreSQL rechecks the predicate after waiting for competing transactions.
CREATE FUNCTION public.sellflow_apply_payout() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  UPDATE public."Order"
  SET "paidOutAmount" = "paidOutAmount" + NEW."amount",
      "updatedAt" = CURRENT_TIMESTAMP
  WHERE "companyId" = NEW."companyId" AND "id" = NEW."orderId"
    AND "collectedAmount" - "paidOutAmount" >= NEW."amount";

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payout exceeds the available COD balance' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sellflow_apply_payout() FROM PUBLIC;

CREATE TRIGGER "Payout_apply_to_order"
AFTER INSERT ON public."Payout"
FOR EACH ROW EXECUTE FUNCTION public.sellflow_apply_payout();

CREATE FUNCTION public.sellflow_reject_payout_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  RAISE EXCEPTION 'Payouts are append-only' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER "Payout_append_only"
BEFORE UPDATE OR DELETE ON public."Payout"
FOR EACH ROW EXECUTE FUNCTION public.sellflow_reject_payout_change();

CREATE FUNCTION public.sellflow_check_shipment() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM 1 FROM public."Order"
  WHERE "companyId" = NEW."companyId" AND "storeId" = NEW."storeId" AND "id" = NEW."orderId"
    AND "confirmationStatus" = 'CONFIRMED'
    AND EXISTS (SELECT 1 FROM public."OrderItem"
      WHERE "companyId" = NEW."companyId" AND "orderId" = NEW."orderId")
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shipment requires a confirmed order containing at least one item' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Shipment_requires_confirmation"
BEFORE INSERT OR UPDATE OF "companyId", "storeId", "orderId" ON public."Shipment"
FOR EACH ROW EXECUTE FUNCTION public.sellflow_check_shipment();

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'sellflow_tenant') THEN
    CREATE ROLE sellflow_tenant NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END;
$$;

GRANT USAGE ON SCHEMA public TO sellflow_tenant;
GRANT SELECT ON public."Company" TO sellflow_tenant;

ALTER TABLE public."Company" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Company" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public."Company"
  USING ("id" = NULLIF(current_setting('sellflow.company_id', true), ''));

DO $$
DECLARE
  target_table text;
  write_columns text;
  tenant_policy text := '"companyId" = NULLIF(current_setting(''sellflow.company_id'', true), '''')'
    || ' AND EXISTS (SELECT 1 FROM public."Company" c WHERE c."id" = "companyId" AND c."status" = ''ACTIVE'')';
BEGIN
  FOREACH target_table IN ARRAY ARRAY[
    'Membership', 'Invitation', 'Store', 'Customer', 'Order', 'OrderItem', 'OrderHistory',
    'ConfirmationToken', 'MessageTemplate', 'MessageLog', 'AutomationRule', 'AutomationExecution',
    'Carrier', 'Shipment', 'Payout', 'ImportBatch', 'ImportRow', 'Notification', 'BackgroundJob'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target_table);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', target_table);
    EXECUTE format('CREATE POLICY tenant_scope ON public.%I USING (%s) WITH CHECK (%s)',
      target_table, tenant_policy, tenant_policy);
    EXECUTE format('GRANT SELECT ON public.%I TO sellflow_tenant', target_table);

    IF target_table = 'Order' THEN
      SELECT string_agg(quote_ident(columns.column_name), ', ')
      INTO write_columns FROM information_schema.columns
      WHERE table_schema = 'public' AND columns.table_name = target_table
        AND column_name NOT IN ('codStatus', 'paidOutAmount');
      EXECUTE format('GRANT INSERT (%s) ON TABLE public."Order" TO sellflow_tenant', write_columns);
    ELSE
      EXECUTE format('GRANT INSERT ON public.%I TO sellflow_tenant', target_table);
    END IF;

    IF target_table NOT IN ('Payout', 'OrderHistory') THEN
      SELECT string_agg(quote_ident(columns.column_name), ', ')
      INTO write_columns FROM information_schema.columns
      WHERE table_schema = 'public' AND columns.table_name = target_table
        AND column_name NOT IN ('id', 'companyId', 'storeId', 'codStatus', 'paidOutAmount');
      EXECUTE format('GRANT UPDATE (%s) ON public.%I TO sellflow_tenant', write_columns, target_table);
    END IF;
  END LOOP;
END;
$$;

GRANT DELETE ON public."OrderItem" TO sellflow_tenant;

COMMIT;
