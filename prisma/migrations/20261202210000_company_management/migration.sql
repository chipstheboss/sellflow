BEGIN;

-- Restrict privileged lookups to an active merchant in the selected company.
CREATE FUNCTION public.sellflow_can_manage_company(actor_id text, target_company text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (
    SELECT FROM public."Company" c
    JOIN public."Membership" m ON m."companyId" = c.id
    JOIN public."User" u ON u.id = m."userId"
    WHERE c.id = target_company AND c.status = 'ACTIVE' AND u.id = actor_id
      AND NOT u."isPlatformAdmin" AND m.active AND m.role = 'MERCHANT'
  );
$$;

CREATE FUNCTION public.sellflow_list_team(actor_id text, target_company text)
RETURNS TABLE (id text, name text, email text, role public."MembershipRole", active boolean, "isSelf" boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT m.id, u.name, u.email, m.role, m.active, u.id = actor_id
  FROM public."Membership" m JOIN public."User" u ON u.id = m."userId"
  WHERE m."companyId" = target_company AND public.sellflow_can_manage_company(actor_id, target_company)
  ORDER BY m.active DESC, m.role, u.email, m.id;
$$;

CREATE FUNCTION public.sellflow_rename_company(actor_id text, target_company text, new_name text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM 1 FROM public."Company" WHERE id = target_company FOR UPDATE;
  IF NOT public.sellflow_can_manage_company(actor_id, target_company) THEN RETURN false; END IF;
  UPDATE public."Company" SET name = new_name, "updatedAt" = CURRENT_TIMESTAMP WHERE id = target_company;
  RETURN FOUND;
END;
$$;

CREATE FUNCTION public.sellflow_manage_member(
  actor_id text, target_company text, target_member text,
  new_role public."MembershipRole", new_active boolean
)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  member public."Membership"%ROWTYPE;
  next_role public."MembershipRole";
  next_active boolean;
BEGIN
  -- A company lock serializes membership changes and invitation acceptance.
  PERFORM 1 FROM public."Company" WHERE id = target_company FOR UPDATE;
  IF NOT public.sellflow_can_manage_company(actor_id, target_company) THEN RETURN 'NOT_FOUND'; END IF;

  SELECT * INTO member FROM public."Membership"
  WHERE "companyId" = target_company AND id = target_member FOR UPDATE;
  IF NOT FOUND THEN RETURN 'NOT_FOUND'; END IF;
  next_role := COALESCE(new_role, member.role);
  next_active := COALESCE(new_active, member.active);
  IF member.role = next_role AND member.active = next_active THEN RETURN 'OK'; END IF;
  IF member."userId" = actor_id THEN RETURN 'SELF'; END IF;

  IF member.active AND member.role = 'MERCHANT' AND (NOT next_active OR next_role <> 'MERCHANT')
    AND NOT EXISTS (
      SELECT FROM public."Membership" m JOIN public."User" u ON u.id = m."userId"
      WHERE m."companyId" = target_company AND m.id <> target_member
        AND m.active AND m.role = 'MERCHANT' AND NOT u."isPlatformAdmin"
    ) THEN RETURN 'LAST_MERCHANT'; END IF;

  UPDATE public."Membership"
  SET role = next_role, active = next_active, "updatedAt" = CURRENT_TIMESTAMP
  WHERE id = target_member AND "companyId" = target_company;
  RETURN 'OK';
END;
$$;

REVOKE ALL ON FUNCTION public.sellflow_can_manage_company(text, text),
  public.sellflow_list_team(text, text), public.sellflow_rename_company(text, text, text),
  public.sellflow_manage_member(text, text, text, public."MembershipRole", boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sellflow_list_team(text, text), public.sellflow_rename_company(text, text, text),
  public.sellflow_manage_member(text, text, text, public."MembershipRole", boolean) TO sellflow_auth;
REVOKE UPDATE (role, active) ON public."Membership" FROM sellflow_tenant;

CREATE FUNCTION public.sellflow_check_active_store() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  -- Lock against concurrent deactivation, including ordinary non-key updates.
  PERFORM 1 FROM public."Store"
  WHERE "companyId" = NEW."companyId" AND id = NEW."storeId" AND active FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'A new order requires an active store' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Order_requires_active_store"
BEFORE INSERT ON public."Order" FOR EACH ROW EXECUTE FUNCTION public.sellflow_check_active_store();

COMMIT;
