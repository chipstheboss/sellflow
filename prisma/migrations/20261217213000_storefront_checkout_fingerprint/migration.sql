-- Keep existing storefront orders readable; their original payload cannot be reconstructed reliably.
ALTER TABLE public."Order" ADD COLUMN "checkoutFingerprint" CHAR(64);
