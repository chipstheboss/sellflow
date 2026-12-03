ALTER TABLE public."BackgroundJob"
  DROP CONSTRAINT "BackgroundJob_target_and_attempts_check",
  ADD CONSTRAINT "BackgroundJob_target_and_attempts_check"
  CHECK (
    "attempts" >= 0 AND "maxAttempts" > 0 AND "attempts" <= "maxAttempts"
    AND (
      ("type" = 'IMPORT_CSV' AND "importBatchId" IS NOT NULL AND "orderId" IS NULL)
      OR ("type" NOT IN ('IMPORT_CSV', 'INTEGRATION') AND "orderId" IS NOT NULL AND "importBatchId" IS NULL)
      OR ("type" = 'INTEGRATION' AND "importBatchId" IS NULL AND COALESCE("payload"->>'purpose' = 'INTEGRATION', false)
        AND (
          ("payload"->>'action' = 'SHOPIFY_ORDER' AND "orderId" IS NULL)
          OR ("payload"->>'action' IN ('WHATSAPP_STATUS', 'CARRIER_STATUS'))
          OR ("payload"->>'action' IN ('CARRIER_CREATE', 'CARRIER_SYNC') AND "orderId" IS NOT NULL)
        ) IS TRUE)
    )
  );
