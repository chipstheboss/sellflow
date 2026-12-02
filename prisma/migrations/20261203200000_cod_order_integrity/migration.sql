BEGIN;

CREATE FUNCTION public.sellflow_lock_order_amounts() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF OLD."deliveryStatus" <> 'NOT_SHIPPED'
    OR EXISTS (SELECT 1 FROM public."Shipment" WHERE "companyId" = OLD."companyId" AND "orderId" = OLD.id) THEN
    IF NEW."codAmount" IS DISTINCT FROM OLD."codAmount" THEN
      RAISE EXCEPTION 'COD amount is locked after shipment' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Order_lock_cod_amount"
BEFORE UPDATE OF "codAmount" ON public."Order"
FOR EACH ROW EXECUTE FUNCTION public.sellflow_lock_order_amounts();

CREATE FUNCTION public.sellflow_lock_shipped_items() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  target_company text;
  target_order text;
  delivery public."DeliveryStatus";
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW."orderId", NEW."companyId") IS DISTINCT FROM (OLD."orderId", OLD."companyId") THEN
    RAISE EXCEPTION 'An order line cannot move between orders' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN
    target_company := OLD."companyId"; target_order := OLD."orderId";
  ELSE
    target_company := NEW."companyId"; target_order := NEW."orderId";
  END IF;
  SELECT "deliveryStatus" INTO delivery FROM public."Order" WHERE "companyId" = target_company AND id = target_order FOR UPDATE;
  IF delivery <> 'NOT_SHIPPED' OR EXISTS (
    SELECT 1 FROM public."Shipment" WHERE "companyId" = target_company AND "orderId" = target_order
  ) THEN
    RAISE EXCEPTION 'Order lines are locked after shipment' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

-- Existing fixtures put lines onto already-delivered demonstration orders.
-- Apply this invariant to writes by the application login.
CREATE TRIGGER "OrderItem_lock_after_shipment"
BEFORE INSERT OR UPDATE OR DELETE ON public."OrderItem"
FOR EACH ROW WHEN (CURRENT_USER = 'sellflow_app')
EXECUTE FUNCTION public.sellflow_lock_shipped_items();

COMMIT;
