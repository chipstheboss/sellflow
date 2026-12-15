BEGIN;

ALTER TYPE public."MembershipRole" ADD VALUE 'DRIVER';
ALTER TYPE public."HistoryOrigin" ADD VALUE 'DRIVER';
ALTER TYPE public."HistoryEvent" ADD VALUE 'DRIVER_ASSIGNED';

ALTER TABLE public."Shipment" ADD COLUMN "driverMembershipId" TEXT;
ALTER TABLE public."Shipment" ADD CONSTRAINT "Shipment_companyId_driverMembershipId_fkey"
  FOREIGN KEY ("companyId", "driverMembershipId") REFERENCES public."Membership"("companyId", id)
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "Shipment_companyId_driverMembershipId_shippedAt_id_idx"
  ON public."Shipment"("companyId", "driverMembershipId", "shippedAt", id);

GRANT UPDATE ("driverMembershipId") ON public."Shipment" TO sellflow_tenant;

COMMIT;
