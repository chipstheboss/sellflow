BEGIN;

ALTER TABLE public."Shipment"
  ADD COLUMN "driverLocationSession" uuid,
  ADD COLUMN "driverLocationMembershipVersion" timestamptz(3),
  ADD COLUMN "driverLatitude" double precision,
  ADD COLUMN "driverLongitude" double precision,
  ADD COLUMN "driverLocationAt" timestamptz(3),
  ADD CONSTRAINT "Shipment_driver_location_check" CHECK (
    num_nonnulls("driverLocationSession", "driverLocationMembershipVersion", "driverLatitude", "driverLongitude", "driverLocationAt") = 0
    OR (
      num_nonnulls("driverLocationSession", "driverLocationMembershipVersion", "driverLatitude", "driverLongitude", "driverLocationAt") = 5
      AND "driverMembershipId" IS NOT NULL AND "integrationKey" IS NULL
      AND "driverLatitude" BETWEEN -90 AND 90 AND "driverLongitude" BETWEEN -180 AND 180
    )
  );

GRANT UPDATE ("driverLocationSession", "driverLocationMembershipVersion", "driverLatitude", "driverLongitude", "driverLocationAt")
  ON public."Shipment" TO sellflow_tenant;

CREATE INDEX "Order_clientUserId_createdAt_id_idx" ON public."Order" ("clientUserId", "createdAt", id);

CREATE FUNCTION public.sellflow_customer_orders(actor_id text)
RETURNS TABLE (reference text, store text, "confirmationStatus" public."ConfirmationStatus",
  "deliveryStatus" public."DeliveryStatus", "createdAt" timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT o.reference, s.name, o."confirmationStatus", o."deliveryStatus", o."createdAt"
  FROM public."Order" o
  JOIN public."Company" c ON c.id = o."companyId"
  JOIN public."Store" s ON (s."companyId", s.id) = (o."companyId", o."storeId")
  WHERE o."clientUserId" = actor_id AND c.status = 'ACTIVE'
  ORDER BY o."createdAt" DESC, o.id DESC LIMIT 50;
$$;

CREATE FUNCTION public.sellflow_customer_order_scope(actor_id text, requested_reference text)
RETURNS TABLE (id text, "companyId" text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT o.id, o."companyId" FROM public."Order" o
  JOIN public."Company" c ON c.id = o."companyId"
  WHERE o."clientUserId" = actor_id AND o.reference = requested_reference AND c.status = 'ACTIVE'
  ORDER BY o."createdAt" DESC, o.id DESC LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.sellflow_customer_orders(text), public.sellflow_customer_order_scope(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sellflow_customer_orders(text), public.sellflow_customer_order_scope(text, text) TO sellflow_auth;

COMMIT;
