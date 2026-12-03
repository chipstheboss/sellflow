BEGIN;

CREATE VIEW public.sellflow_valid_shipping_orders WITH (security_invoker = true) AS
SELECT o."companyId", o.id AS "orderId", o."confirmationStatus", o."deliveryStatus"
FROM public."Order" o
JOIN public."Customer" c ON c."companyId" = o."companyId" AND c.id = o."customerId"
WHERE length(btrim(c.name)) >= 2 AND c.phone ~ '^\+?[0-9]{8,15}$'
  AND length(btrim(o."shippingAddress")) >= 3 AND length(btrim(o."shippingCity")) >= 2 AND o."codAmount" > 0
  AND EXISTS (
    SELECT 1 FROM public."OrderItem" i WHERE i."companyId" = o."companyId" AND i."orderId" = o.id
  );

GRANT SELECT ON public.sellflow_valid_shipping_orders TO sellflow_tenant;

CREATE OR REPLACE FUNCTION public.sellflow_shipping_details_valid(tenant_id text, target_id text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.sellflow_valid_shipping_orders o
    WHERE o."companyId" = tenant_id AND o."orderId" = target_id
  );
$$;

COMMIT;
