ALTER TYPE public."OrderSource" ADD VALUE 'SHOPIFY';
ALTER TYPE public."MessageChannel" ADD VALUE 'WHATSAPP';
ALTER TYPE public."BackgroundJobType" ADD VALUE 'INTEGRATION';

ALTER TABLE public."Shipment"
  ADD COLUMN "integrationKey" TEXT,
  ADD COLUMN "providerObservedAt" TIMESTAMPTZ(3);

CREATE UNIQUE INDEX "Shipment_companyId_storeId_integrationKey_key"
  ON public."Shipment"("companyId", "storeId", "integrationKey");

ALTER TABLE public."MessageLog"
  ADD COLUMN "providerStatus" TEXT,
  ADD COLUMN "providerObservedAt" TIMESTAMPTZ(3);

GRANT UPDATE ("providerObservedAt") ON public."Shipment" TO sellflow_tenant;
GRANT UPDATE ("providerStatus", "providerObservedAt") ON public."MessageLog" TO sellflow_tenant;

CREATE INDEX "MessageLog_companyId_storeId_channel_providerReference_idx"
  ON public."MessageLog"("companyId", "storeId", "channel", "providerReference");

CREATE OR REPLACE FUNCTION public.sellflow_due_jobs()
RETURNS TABLE (id text, "companyId" text, "runAt" timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT j.id, j."companyId", j."runAt"
  FROM public."BackgroundJob" j JOIN public."Company" c ON c.id = j."companyId"
  WHERE c.status = 'ACTIVE'
    AND j.payload->>'purpose' IN ('ORDER_CONFIRMATION', 'ORDER_AUTOMATION', 'INTEGRATION')
    AND (
      (j.status IN ('PENDING', 'PUBLISHED') AND j."runAt" <= CURRENT_TIMESTAMP + INTERVAL '30 seconds')
      OR (j.status = 'RUNNING' AND j."leaseExpiresAt" <= CURRENT_TIMESTAMP)
    )
  ORDER BY j."runAt", j.id LIMIT 100;
$$;
