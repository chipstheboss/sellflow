BEGIN;

ALTER TABLE public."StoreProduct"
  ADD COLUMN "photoType" text,
  ADD COLUMN "photoBytes" bytea,
  ADD CONSTRAINT "StoreProduct_photo_check" CHECK (
    ("photoType" IS NULL AND "photoBytes" IS NULL)
    OR ("imageUrl" IS NULL AND "photoType" IS NOT NULL AND "photoType" IN ('image/jpeg', 'image/png', 'image/webp')
      AND "photoBytes" IS NOT NULL AND octet_length("photoBytes") BETWEEN 1 AND 2097152)
  );
GRANT UPDATE ("photoType", "photoBytes") ON public."StoreProduct" TO sellflow_tenant;

COMMIT;
