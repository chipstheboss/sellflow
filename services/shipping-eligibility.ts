import { Prisma } from "@prisma/client";

export function readyOrderIds(tx: Prisma.TransactionClient, companyId: string, candidates?: string[]) {
  if (candidates?.length === 0) return Promise.resolve([]);

  return tx.$queryRaw<{ id: string }[]>`
    SELECT o."orderId" AS id FROM public.sellflow_valid_shipping_orders o
    WHERE o."companyId" = ${companyId} AND o."confirmationStatus" = 'CONFIRMED'
      AND o."deliveryStatus" = 'NOT_SHIPPED' AND NOT EXISTS (
        SELECT 1 FROM public."Shipment" s WHERE s."companyId" = o."companyId" AND s."orderId" = o."orderId"
      )
      ${candidates ? Prisma.sql`AND o."orderId" IN (${Prisma.join(candidates)})` : Prisma.empty}`;
}

export async function validShippingDetails(tx: Prisma.TransactionClient, companyId: string, orderId: string) {
  const [result] = await tx.$queryRaw<{ valid: boolean }[]>`
    SELECT public.sellflow_shipping_details_valid(${companyId}, ${orderId}) AS valid`;
  return Boolean(result?.valid);
}
