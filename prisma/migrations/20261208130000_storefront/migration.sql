BEGIN;

ALTER TYPE public."OrderSource" ADD VALUE 'STOREFRONT';

ALTER TABLE public."Store" ADD COLUMN "storefrontPublished" boolean NOT NULL DEFAULT false;
GRANT UPDATE ("storefrontPublished") ON public."Store" TO sellflow_tenant;

CREATE TABLE public."StoreProduct" (
  id text PRIMARY KEY,
  "companyId" text NOT NULL,
  "storeId" text NOT NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  description text CHECK (char_length(description) <= 1000),
  price decimal(14, 2) NOT NULL CHECK (price > 0),
  active boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  CONSTRAINT "StoreProduct_companyId_storeId_fkey" FOREIGN KEY ("companyId", "storeId")
    REFERENCES public."Store" ("companyId", id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "StoreProduct_companyId_storeId_active_name_idx"
  ON public."StoreProduct" ("companyId", "storeId", active, name);
ALTER TABLE public."StoreProduct" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."StoreProduct" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON public."StoreProduct"
  USING (
    "companyId" = NULLIF(current_setting('sellflow.company_id', true), '')
    AND EXISTS (SELECT 1 FROM public."Company" c WHERE c.id = "companyId" AND c.status = 'ACTIVE')
  );
GRANT SELECT, INSERT ON public."StoreProduct" TO sellflow_tenant;
GRANT UPDATE (name, description, price, active, "updatedAt") ON public."StoreProduct" TO sellflow_tenant;

ALTER TABLE public."Order"
  ADD COLUMN "clientUserId" text,
  ADD COLUMN "checkoutId" text,
  ADD CONSTRAINT "Order_clientUserId_fkey" FOREIGN KEY ("clientUserId")
    REFERENCES public."User" (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Order_storefront_identity_check" CHECK (
    CASE WHEN source::text = 'STOREFRONT' THEN "clientUserId" IS NOT NULL AND "checkoutId" IS NOT NULL
      ELSE "clientUserId" IS NULL AND "checkoutId" IS NULL END
  );
CREATE UNIQUE INDEX "Order_storefront_checkout_key"
  ON public."Order" ("companyId", "storeId", "clientUserId", "checkoutId");

CREATE FUNCTION public.sellflow_storefront_scope(requested_id text)
RETURNS TABLE ("companyId" text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT s."companyId" FROM public."Store" s JOIN public."Company" c ON c.id = s."companyId"
  WHERE s.id = requested_id AND s.active AND s."storefrontPublished" AND c.status = 'ACTIVE';
$$;

CREATE FUNCTION public.sellflow_list_storefronts(after_id text)
RETURNS TABLE (id text, name text, city text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT s.id, s.name, s.city FROM public."Store" s JOIN public."Company" c ON c.id = s."companyId"
  WHERE s.id > after_id AND s.active AND s."storefrontPublished" AND c.status = 'ACTIVE'
  ORDER BY s.id LIMIT 25;
$$;

REVOKE ALL ON FUNCTION public.sellflow_storefront_scope(text), public.sellflow_list_storefronts(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sellflow_storefront_scope(text), public.sellflow_list_storefronts(text) TO sellflow_tenant;

COMMIT;
