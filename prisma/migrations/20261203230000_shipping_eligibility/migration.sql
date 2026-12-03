BEGIN;

CREATE FUNCTION public.sellflow_shipping_details_valid(tenant_id text, target_id text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public."Order" o
    JOIN public."Customer" c ON c."companyId" = o."companyId" AND c.id = o."customerId"
    WHERE o."companyId" = tenant_id AND o.id = target_id
      AND length(btrim(c.name)) >= 2 AND c.phone ~ '^\+?[0-9]{8,15}$'
      AND length(btrim(o."shippingAddress")) >= 3 AND length(btrim(o."shippingCity")) >= 2 AND o."codAmount" > 0
      AND EXISTS (SELECT 1 FROM public."OrderItem" i WHERE i."companyId" = o."companyId" AND i."orderId" = o.id)
  );
$$;

CREATE OR REPLACE FUNCTION public.sellflow_check_shipment() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM 1 FROM public."Order"
  WHERE "companyId" = NEW."companyId" AND "storeId" = NEW."storeId" AND id = NEW."orderId"
    AND "confirmationStatus" = 'CONFIRMED'
  FOR UPDATE;
  IF NOT FOUND OR NOT public.sellflow_shipping_details_valid(NEW."companyId", NEW."orderId") THEN
    RAISE EXCEPTION 'Shipment requires a confirmed order with valid contact details and at least one item' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
