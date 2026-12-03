import type { Prisma } from "@prisma/client";
import { carrierCreateKey, integrationPurpose, type IntegrationScope } from "../lib/integrations/config";

export type IntegrationTask = {
  key: string;
  orderId?: string;
  action: "SHOPIFY_ORDER" | "WHATSAPP_STATUS" | "CARRIER_CREATE" | "CARRIER_STATUS" | "CARRIER_SYNC";
  mode: "simulated" | "live";
  data: Prisma.InputJsonObject;
};

export async function enqueueIntegration(tx: Prisma.TransactionClient, scope: IntegrationScope, tasks: IntegrationTask[]) {
  if (!tasks.length) return 0;
  const result = await tx.backgroundJob.createMany({
    data: tasks.map(({ action, key, orderId, mode, data }) => ({
      ...scope, orderId, type: "INTEGRATION", idempotencyKey: key,
      payload: { purpose: integrationPurpose, action, mode, data },
    })),
    skipDuplicates: true,
  });
  return result.count;
}

export function carrierRequest(tx: Prisma.TransactionClient, companyId: string, orderId: string) {
  return tx.backgroundJob.findUnique({
    where: { companyId_idempotencyKey: { companyId, idempotencyKey: carrierCreateKey(orderId) } },
    select: { id: true, status: true, lastErrorCode: true, payload: true },
  });
}

export async function carrierBlocksManual(tx: Prisma.TransactionClient, companyId: string, orderId: string) {
  const job = await carrierRequest(tx, companyId, orderId);
  return Boolean(job && !(job.status === "FAILED" && job.lastErrorCode === "PROVIDER_REJECTED"));
}
