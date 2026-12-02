BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'sellflow_auth') THEN
    CREATE ROLE sellflow_auth LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOBYPASSRLS;
  END IF;
END;
$$;

GRANT USAGE ON SCHEMA public TO sellflow_auth;
GRANT SELECT ON public."User" TO sellflow_auth;
GRANT INSERT ("id", "name", "email", "emailVerified", "image", "updatedAt") ON public."User" TO sellflow_auth;
GRANT UPDATE ("name", "email", "emailVerified", "image", "updatedAt") ON public."User" TO sellflow_auth;
GRANT SELECT, INSERT ON public."Account" TO sellflow_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."Session" TO sellflow_auth;

-- Pre-tenant lookups return memberships for the authenticated user only.
CREATE FUNCTION public.sellflow_memberships(actor_id text)
RETURNS TABLE ("companyId" text, name text, role public."MembershipRole", status public."CompanyStatus", active boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT c.id, c.name, m.role, c.status, m.active
  FROM public."Membership" m JOIN public."Company" c ON c.id = m."companyId"
  WHERE m."userId" = actor_id
  ORDER BY c.name, c.id;
$$;

CREATE FUNCTION public.sellflow_create_company(actor_id text, company_id text, member_id text, company_name text, company_slug text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  admin_flag boolean;
BEGIN
  SELECT "isPlatformAdmin" INTO admin_flag FROM public."User" WHERE id = actor_id FOR UPDATE;
  IF NOT FOUND OR admin_flag THEN RETURN NULL; END IF;
  IF EXISTS (SELECT FROM public."Membership" WHERE "userId" = actor_id) THEN RETURN NULL; END IF;
  INSERT INTO public."Company" (id, slug, name, "updatedAt")
  VALUES (company_id, company_slug, company_name, CURRENT_TIMESTAMP);
  INSERT INTO public."Membership" (id, "companyId", "userId", role, "updatedAt")
  VALUES (member_id, company_id, actor_id, 'MERCHANT', CURRENT_TIMESTAMP);
  RETURN company_id;
END;
$$;

CREATE FUNCTION public.sellflow_accept_invitation(actor_id text, invitation_hash text, member_id text)
RETURNS TABLE ("companyId" text, role public."MembershipRole")
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  actor public."User"%ROWTYPE;
  invite public."Invitation"%ROWTYPE;
  existing public."Membership"%ROWTYPE;
BEGIN
  SELECT * INTO actor FROM public."User" WHERE id = actor_id FOR UPDATE;
  IF NOT FOUND OR actor."isPlatformAdmin" OR actor."emailVerified" IS NULL THEN RETURN; END IF;

  SELECT i.* INTO invite FROM public."Invitation" i
    WHERE i."tokenHash" = invitation_hash AND lower(i.email) = lower(actor.email)
      AND i."revokedAt" IS NULL AND i."expiresAt" > clock_timestamp()
    FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM 1 FROM public."Company" WHERE id = invite."companyId" AND status = 'ACTIVE' FOR SHARE;
  IF NOT FOUND THEN RETURN; END IF;

  SELECT m.* INTO existing FROM public."Membership" m
    WHERE m."companyId" = invite."companyId" AND m."userId" = actor_id FOR UPDATE;

  IF invite."acceptedAt" IS NOT NULL THEN
    IF existing.active THEN RETURN QUERY SELECT existing."companyId", existing.role; END IF;
    RETURN;
  END IF;

  IF existing.id IS NULL THEN
    INSERT INTO public."Membership" (id, "companyId", "userId", role, "updatedAt")
    VALUES (member_id, invite."companyId", actor_id, invite.role, CURRENT_TIMESTAMP);
  ELSIF NOT existing.active THEN
    -- A revoked membership remains revoked until a separate management action.
    RETURN;
  END IF;

  UPDATE public."Invitation" SET "acceptedAt" = clock_timestamp() WHERE id = invite.id;
  RETURN QUERY SELECT invite."companyId", COALESCE(existing.role, invite.role);
END;
$$;

CREATE FUNCTION public.sellflow_admin_companies(actor_id text)
RETURNS TABLE (id text, name text, status public."CompanyStatus", "createdAt" timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT c.id, c.name, c.status, c."createdAt"
  FROM public."Company" c
  WHERE EXISTS (SELECT FROM public."User" u WHERE u.id = actor_id AND u."isPlatformAdmin")
  ORDER BY c."createdAt" DESC;
$$;

CREATE FUNCTION public.sellflow_set_company_status(actor_id text, company_id text, target_status public."CompanyStatus")
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM public."User" WHERE id = actor_id AND "isPlatformAdmin") THEN
    RETURN false;
  END IF;
  UPDATE public."Company"
  SET status = target_status,
      "suspendedAt" = CASE WHEN target_status = 'SUSPENDED' THEN COALESCE("suspendedAt", CURRENT_TIMESTAMP) ELSE NULL END,
      "updatedAt" = CURRENT_TIMESTAMP
  WHERE id = company_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.sellflow_memberships(text),
  public.sellflow_create_company(text, text, text, text, text),
  public.sellflow_accept_invitation(text, text, text),
  public.sellflow_admin_companies(text),
  public.sellflow_set_company_status(text, text, public."CompanyStatus") FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sellflow_memberships(text),
  public.sellflow_create_company(text, text, text, text, text),
  public.sellflow_accept_invitation(text, text, text),
  public.sellflow_admin_companies(text),
  public.sellflow_set_company_status(text, text, public."CompanyStatus") TO sellflow_auth;

COMMIT;
