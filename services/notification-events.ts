import type { NotificationType, Prisma } from "@prisma/client";

export async function notifyMerchants(tx: Prisma.TransactionClient, companyId: string, orderId: string,
  type: NotificationType, occurrence = orderId) {
  const recipients = await tx.membership.findMany({
    where: { companyId, role: "MERCHANT", active: true }, select: { id: true },
  });
  await tx.notification.createMany({
    data: recipients.map(({ id }) => ({
      companyId, orderId, recipientMembershipId: id, type, idempotencyKey: `${type}:${occurrence}`,
    })),
    skipDuplicates: true,
  });
}
