BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'sellflow_dispatcher') THEN
    CREATE ROLE sellflow_dispatcher LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END;
$$;
GRANT USAGE ON SCHEMA public TO sellflow_dispatcher;

CREATE FUNCTION public.sellflow_pending_confirmations()
RETURNS TABLE (id text, "companyId" text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT j.id, j."companyId"
  FROM public."BackgroundJob" j JOIN public."Company" c ON c.id = j."companyId"
  WHERE c.status = 'ACTIVE' AND j.type = 'SEND_MESSAGE' AND j.payload->>'purpose' = 'ORDER_CONFIRMATION'
    AND (j.status = 'PENDING' OR (j.status = 'RUNNING' AND j."leaseExpiresAt" <= CURRENT_TIMESTAMP))
    AND j."runAt" <= CURRENT_TIMESTAMP
  ORDER BY j."runAt", j.id LIMIT 50;
$$;

CREATE FUNCTION public.sellflow_confirmation_scope(token_hash text)
RETURNS TABLE ("companyId" text, "orderId" text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT t."companyId", t."orderId"
  FROM public."ConfirmationToken" t
  JOIN public."Company" c ON c.id = t."companyId"
  WHERE t."tokenHash" = token_hash AND c.status = 'ACTIVE';
$$;

CREATE TABLE public."ConfirmationRateLimit" (
  bucket text PRIMARY KEY,
  "windowStart" timestamptz NOT NULL,
  hits integer NOT NULL
);
CREATE INDEX "ConfirmationRateLimit_windowStart_idx" ON public."ConfirmationRateLimit" ("windowStart");

CREATE FUNCTION public.sellflow_confirmation_limit(rate_bucket text, max_hits integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  current_window timestamptz := date_trunc('minute', clock_timestamp());
  allowed boolean;
BEGIN
  IF length(rate_bucket) > 100 OR max_hits < 1 OR max_hits > 1000 THEN RETURN false; END IF;
  INSERT INTO public."ConfirmationRateLimit" AS limits (bucket, "windowStart", hits)
  VALUES (rate_bucket, current_window, 1)
  ON CONFLICT (bucket) DO UPDATE
  SET "windowStart" = GREATEST(limits."windowStart", EXCLUDED."windowStart"),
      hits = CASE WHEN limits."windowStart" < EXCLUDED."windowStart" THEN 1 ELSE limits.hits + 1 END
  WHERE limits."windowStart" < EXCLUDED."windowStart" OR limits.hits < max_hits
  RETURNING true INTO allowed;
  IF random() < 0.015625 THEN
    DELETE FROM public."ConfirmationRateLimit" WHERE "windowStart" < current_window - INTERVAL '2 minutes';
  END IF;
  RETURN COALESCE(allowed, false);
END;
$$;

REVOKE ALL ON FUNCTION public.sellflow_pending_confirmations(), public.sellflow_confirmation_scope(text),
  public.sellflow_confirmation_limit(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sellflow_pending_confirmations() TO sellflow_dispatcher;
GRANT EXECUTE ON FUNCTION public.sellflow_confirmation_scope(text), public.sellflow_confirmation_limit(text, integer) TO sellflow_tenant;

COMMIT;
