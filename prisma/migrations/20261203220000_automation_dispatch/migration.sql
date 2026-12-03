BEGIN;

CREATE FUNCTION public.sellflow_due_jobs()
RETURNS TABLE (id text, "companyId" text, "runAt" timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT j.id, j."companyId", j."runAt"
  FROM public."BackgroundJob" j JOIN public."Company" c ON c.id = j."companyId"
  WHERE c.status = 'ACTIVE'
    AND j.payload->>'purpose' IN ('ORDER_CONFIRMATION', 'ORDER_AUTOMATION')
    AND (
      (j.status IN ('PENDING', 'PUBLISHED') AND j."runAt" <= CURRENT_TIMESTAMP + INTERVAL '30 seconds')
      OR (j.status = 'RUNNING' AND j."leaseExpiresAt" <= CURRENT_TIMESTAMP)
    )
  ORDER BY j."runAt", j.id LIMIT 100;
$$;

REVOKE ALL ON FUNCTION public.sellflow_due_jobs() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sellflow_due_jobs() TO sellflow_dispatcher;

INSERT INTO public."AutomationRule" (id, "companyId", "storeId", name, trigger, action, "delayMinutes", active, "updatedAt")
SELECT 'auto-' || md5(s.id || ':' || r.key), s."companyId", s.id, r.name,
       r.trigger::public."AutomationTrigger", r.action::public."AutomationAction", r.delay, r.active, CURRENT_TIMESTAMP
FROM public."Store" s CROSS JOIN (VALUES
  ('confirmation', 'Demande de confirmation', 'ORDER_CREATED', 'SEND_CONFIRMATION', 0, true),
  ('reminder', 'Relance sans réponse', 'NO_ANSWER', 'SEND_REMINDER', 1440, true),
  ('assignment', 'Affectation à un agent', 'NO_ANSWER', 'ASSIGN_AGENT', 2880, true),
  ('ready', 'Prête à expédier', 'ORDER_CONFIRMED', 'MARK_READY_TO_SHIP', 0, true),
  ('confirmed', 'Notifier la confirmation', 'ORDER_CONFIRMED', 'NOTIFY_MERCHANT', 0, true),
  ('cancelled', 'Notifier l’annulation', 'ORDER_CANCELLED', 'NOTIFY_MERCHANT', 0, true),
  ('thanks', 'Remercier après livraison', 'ORDER_DELIVERED', 'SEND_THANK_YOU', 0, false)
) AS r(key, name, trigger, action, delay, active)
WHERE NOT EXISTS (
  SELECT FROM public."AutomationRule" a WHERE a."companyId" = s."companyId" AND a."storeId" = s.id
    AND a.trigger = r.trigger::public."AutomationTrigger" AND a.action = r.action::public."AutomationAction"
)
ON CONFLICT DO NOTHING;

COMMIT;
