BEGIN;

ALTER TABLE public."StoreProduct" ADD COLUMN "imageUrl" text;
GRANT UPDATE ("imageUrl") ON public."StoreProduct" TO sellflow_tenant;

COMMIT;
