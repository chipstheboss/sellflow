BEGIN;

CREATE TYPE public."RegistrationRole" AS ENUM ('CLIENT', 'SELLER', 'DRIVER');
CREATE TYPE public."StorefrontApproval" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE public."User" ADD COLUMN "registrationRole" public."RegistrationRole";
GRANT INSERT ("registrationRole") ON public."User" TO sellflow_auth;

ALTER TABLE public."Company" ADD COLUMN "storefrontApproval" public."StorefrontApproval" NOT NULL DEFAULT 'APPROVED';
ALTER TABLE public."Company" ALTER COLUMN "storefrontApproval" SET DEFAULT 'PENDING';

CREATE TABLE public."EmailCredential" (
  "userId" text PRIMARY KEY REFERENCES public."User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "passwordHash" text NOT NULL
);

CREATE TABLE public."EmailRegistration" (
  email text PRIMARY KEY,
  id uuid NOT NULL,
  name text NOT NULL,
  role public."RegistrationRole" NOT NULL,
  "passwordHash" text NOT NULL,
  "codeHash" text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  "expiresAt" timestamptz(3) NOT NULL,
  "sentAt" timestamptz(3) NOT NULL
);
CREATE UNIQUE INDEX "EmailRegistration_id_key" ON public."EmailRegistration"(id);
CREATE INDEX "EmailRegistration_expiresAt_idx" ON public."EmailRegistration"("expiresAt");

GRANT SELECT, INSERT ON public."EmailCredential" TO sellflow_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."EmailRegistration" TO sellflow_auth;
GRANT EXECUTE ON FUNCTION public.sellflow_confirmation_limit(text, integer) TO sellflow_auth;

CREATE OR REPLACE FUNCTION public.sellflow_create_company(actor_id text, company_id text, member_id text, company_name text, company_slug text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  actor public."User"%ROWTYPE;
BEGIN
  SELECT * INTO actor FROM public."User" WHERE id = actor_id FOR UPDATE;
  IF NOT FOUND OR actor."isPlatformAdmin" OR actor."emailVerified" IS NULL
    OR (actor."registrationRole" IS NOT NULL AND actor."registrationRole" <> 'SELLER') THEN RETURN NULL; END IF;
  IF EXISTS (SELECT FROM public."Membership" WHERE "userId" = actor_id) THEN RETURN NULL; END IF;
  INSERT INTO public."Company" (id, slug, name, "updatedAt")
  VALUES (company_id, company_slug, company_name, CURRENT_TIMESTAMP);
  INSERT INTO public."Membership" (id, "companyId", "userId", role, "updatedAt")
  VALUES (member_id, company_id, actor_id, 'MERCHANT', CURRENT_TIMESTAMP);
  RETURN company_id;
END;
$$;

CREATE FUNCTION public.sellflow_admin_storefronts(actor_id text)
RETURNS TABLE (id text, name text, status public."CompanyStatus", "createdAt" timestamptz,
  "storefrontApproval" public."StorefrontApproval")
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT c.id, c.name, c.status, c."createdAt", c."storefrontApproval"
  FROM public."Company" c
  WHERE EXISTS (SELECT FROM public."User" u WHERE u.id = actor_id AND u."isPlatformAdmin");
$$;

CREATE FUNCTION public.sellflow_review_storefront(actor_id text, company_id text, decision public."StorefrontApproval")
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF decision NOT IN ('APPROVED', 'REJECTED')
    OR NOT EXISTS (SELECT FROM public."User" WHERE id = actor_id AND "isPlatformAdmin") THEN RETURN false; END IF;

  UPDATE public."Company" SET "storefrontApproval" = decision, "updatedAt" = CURRENT_TIMESTAMP
  WHERE id = company_id AND status = 'ACTIVE' AND "storefrontApproval" <> 'APPROVED';
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.sellflow_admin_storefronts(text),
  public.sellflow_review_storefront(text, text, public."StorefrontApproval") FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sellflow_admin_storefronts(text),
  public.sellflow_review_storefront(text, text, public."StorefrontApproval") TO sellflow_auth;

COMMIT;
