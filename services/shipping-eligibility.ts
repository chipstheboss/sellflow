import { Prisma } from "@prisma/client";

export function readyOrderIds(tx: Prisma.TransactionClient, companyId: string, candidates?: string[]) {
  return tx.$queryRaw<{ id: string }[]>`
    SELECT o.id FROM public."Order" o
    WHERE o."companyId" = ${companyId} AND o."confirmationStatus" = 'CONFIRMED'
      AND o."deliveryStatus" = 'NOT_SHIPPED' AND NOT EXISTS (
        SELECT 1 FROM public."Shipment" s WHERE s."companyId" = o."companyId" AND s."orderId" = o.id
      )
      AND public.sellflow_shipping_details_valid(o."companyId", o.id)
      ${candidates ? Prisma.sql`AND o.id IN (${Prisma.join(candidates)})` : Prisma.empty}
    ORDER BY o."createdAt" DESC, o.id DESC`;
}

export async function validShippingDetails(tx: Prisma.TransactionClient, companyId: string, orderId: string) {
  const [result] = await tx.$queryRaw<{ valid: boolean }[]>`
    SELECT public.sellflow_shipping_details_valid(${companyId}, ${orderId}) AS valid`;
  return Boolean(result?.valid);
}
