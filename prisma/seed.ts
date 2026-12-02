import { createHash } from "node:crypto";
import { PrismaClient, type ConfirmationStatus, type DeliveryStatus, type Prisma } from "@prisma/client";

const db = new PrismaClient();
const date = (value: string) => new Date(value);
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

const orders: ReadonlyArray<{
  key: string;
  name: string;
  phone: string;
  city: string;
  amount: string;
  confirmation: ConfirmationStatus;
  delivery: DeliveryStatus;
  createdAt: string;
}> = [
  { key: "001", name: "Salma Amrani", phone: "+212600000001", city: "Casablanca", amount: "249.00", confirmation: "CONFIRMED", delivery: "DELIVERED", createdAt: "2026-11-24T10:00:00Z" },
  { key: "002", name: "Amine Idrissi", phone: "+212600000002", city: "Rabat", amount: "179.90", confirmation: "CONFIRMED", delivery: "DELIVERED", createdAt: "2026-11-25T11:00:00Z" },
  { key: "003", name: "Imane Alaoui", phone: "+212600000003", city: "Marrakech", amount: "119.00", confirmation: "PENDING", delivery: "NOT_SHIPPED", createdAt: "2026-12-02T11:00:00Z" },
  { key: "004", name: "Yassine Bennani", phone: "+212600000004", city: "Fès", amount: "95.00", confirmation: "NO_ANSWER", delivery: "NOT_SHIPPED", createdAt: "2026-11-27T09:00:00Z" },
  { key: "005", name: "Nadia Tazi", phone: "+212600000005", city: "Tanger", amount: "149.00", confirmation: "CONFIRMED", delivery: "IN_TRANSIT", createdAt: "2026-12-01T10:00:00Z" },
];

async function seedCompany(
  tx: Prisma.TransactionClient,
  fixture: { slug: string; name: string; city: string; suffix: string },
) {
  const { slug, name, city, suffix } = fixture;
  const companyId = `demo-${slug}`;
  const storeId = `${companyId}-store`;
  const merchantId = `${companyId}-merchant`;
  const agentId = `${companyId}-agent`;
  const carrierId = `${companyId}-carrier`;
  const merchantUserId = `${merchantId}-user`;
  const agentUserId = `${agentId}-user`;

  await tx.company.upsert({
    where: { id: companyId },
    create: { id: companyId, slug, name },
    update: {},
  });

  for (const member of [
    { id: merchantId, userId: merchantUserId, name: `Équipe ${name}`, role: "MERCHANT" as const, localPart: "boutique" },
    { id: agentId, userId: agentUserId, name: `Agent ${name}`, role: "AGENT" as const, localPart: "agent" },
  ]) {
    await tx.user.upsert({
      where: { id: member.userId },
      create: { id: member.userId, email: `${member.localPart}@${slug}.example.test`, name: member.name },
      update: {},
    });
    await tx.membership.upsert({
      where: { id: member.id },
      create: { id: member.id, companyId, userId: member.userId, role: member.role },
      update: {},
    });
  }

  await tx.store.upsert({
    where: { id: storeId },
    create: {
      id: storeId, companyId, name, city, address: "12 avenue de la Démonstration",
      contactPhone: `+2126000001${suffix}`, contactEmail: `boutique@${slug}.example.test`,
    },
    update: {},
  });

  await tx.carrier.upsert({
    where: { id: carrierId },
    create: {
      id: carrierId, companyId, storeId, name: "Atlas Colis (fictif)",
      websiteUrl: "https://atlas-colis.example.test",
      trackingUrlTemplate: "https://atlas-colis.example.test/suivi/{trackingNumber}",
    },
    update: {},
  });

  return { companyId, storeId, merchantId, agentId, carrierId };
}

async function seed() {
  await db.$transaction(async (tx) => {
    const nour = await seedCompany(tx, { slug: "boutique-nour", name: "Boutique Nour", city: "Casablanca", suffix: "01" });
    const rif = await seedCompany(tx, { slug: "atelier-rif", name: "Atelier Rif", city: "Tanger", suffix: "02" });
    const { companyId, storeId, merchantId, agentId, carrierId } = nour;
    const adminId = "demo-platform-admin";
    await tx.user.upsert({
      where: { id: adminId },
      create: { id: adminId, email: "admin@sellflow.example.test", name: "Administration SellFlow", isPlatformAdmin: true },
      update: {},
    });

    const batchId = "demo-nour-import";
    const importDate = date("2026-11-25T11:00:00Z");
    await tx.importBatch.upsert({
      where: { id: batchId },
      create: {
        id: batchId, companyId, storeId, submittedByMembershipId: merchantId, fileName: "commandes-nour.csv",
        idempotencyKey: "demo-csv-novembre", status: "COMPLETED", createdAt: importDate, completedAt: importDate,
      },
      update: {},
    });

    for (const order of orders) {
      const id = `demo-nour-order-${order.key}`;
      const customerId = `${id}-customer`;
      const createdAt = date(order.createdAt);
      const imported = order.key === "002";
      const collected = order.delivery === "DELIVERED";
      const shippedAt = date(imported ? "2026-11-26T13:00:00Z" : order.key === "005" ? "2026-12-01T14:00:00Z" : "2026-11-25T13:00:00Z");
      const collectedAt = date(imported ? "2026-11-27T16:00:00Z" : "2026-11-26T16:00:00Z");

      await tx.customer.upsert({
        where: { id: customerId },
        create: {
          id: customerId, companyId, name: order.name, phone: order.phone,
          email: `client${order.key}@example.test`,
        },
        update: {},
      });
      await tx.order.upsert({
        where: { id },
        create: {
          id, companyId, storeId, customerId, reference: `NOUR-2026-${order.key}`,
          externalReference: imported ? "CSV-2026-002" : null,
          source: imported ? "CSV" : "MANUAL", shippingAddress: "8 rue des Artisans", shippingCity: order.city,
          codAmount: order.amount, confirmationStatus: order.confirmation, deliveryStatus: order.delivery,
          collectedAmount: collected ? order.amount : null, collectedAt: collected ? collectedAt : null,
          assignedToMembershipId: order.key === "004" ? agentId : null, createdAt,
        },
        update: {},
      });
      await tx.orderItem.upsert({
        where: { id: `${id}-item` },
        create: {
          id: `${id}-item`, companyId, orderId: id,
          label: order.key === "001" ? "Coffret de thé" : "Article de boutique", quantity: order.key === "001" ? 2 : 1,
          unitPrice: order.key === "001" ? "124.50" : order.amount,
        },
        update: {},
      });
      await tx.orderHistory.upsert({
        where: { id: `${id}-created` },
        create: {
          id: `${id}-created`, companyId, orderId: id, actorMembershipId: merchantId,
          event: "CREATED", origin: "MERCHANT", idempotencyKey: "created", createdAt,
          nextConfirmation: "TO_PROCESS", nextDelivery: "NOT_SHIPPED", nextCod: "NOT_COLLECTED",
        },
        update: {},
      });
      if (order.delivery !== "NOT_SHIPPED") {
        await tx.shipment.upsert({
          where: { id: `${id}-shipment` },
          create: { id: `${id}-shipment`, companyId, storeId, orderId: id, carrierId, trackingNumber: `ATLAS-NOUR-${order.key}`, shippedAt },
          update: {},
        });
      }
      if (collected) {
        await tx.payout.upsert({
          where: { id: `${id}-payout` },
          create: {
            id: `${id}-payout`, companyId, orderId: id, recordedByMembershipId: merchantId,
            reference: `DEMO-VERSEMENT-${order.key}`, amount: imported ? "100.00" : order.amount,
            paidAt: date("2026-11-28T13:00:00Z"),
          },
          update: {},
        });
      }
    }

    const batchRows = [
      { rowNumber: 2, status: "ACCEPTED" as const, orderId: "demo-nour-order-002", externalReference: "CSV-2026-002" },
      { rowNumber: 3, status: "REJECTED" as const, errorCode: "INVALID_PHONE" },
    ];
    for (const row of batchRows) {
      const id = `demo-nour-import-row-${row.rowNumber}`;
      await tx.importRow.upsert({
        where: { id },
        create: { id, companyId, storeId, batchId, ...row },
        update: {},
      });
    }

    const pendingOrderId = "demo-nour-order-003";
    const templateId = "demo-nour-email-template";
    const ruleId = "demo-nour-confirmation-rule";
    const tokenId = "demo-nour-expired-token";
    await tx.messageTemplate.upsert({
      where: { id: templateId },
      create: {
        id: templateId, companyId, storeId, kind: "CONFIRMATION", channel: "EMAIL",
        subject: "Confirmez la commande {{reference}}",
        body: "Bonjour {{customerName}}, cliquez sur {{confirmationLink}} pour confirmer votre commande.",
      },
      update: {},
    });
    await tx.confirmationToken.upsert({
      where: { id: tokenId },
      create: {
        id: tokenId, companyId, orderId: pendingOrderId, tokenHash: hash(tokenId),
        createdAt: date("2026-12-02T11:05:00Z"), expiresAt: date("2026-12-05T11:05:00Z"),
        revokedAt: date("2026-12-02T11:06:00Z"),
      },
      update: {},
    });
    await tx.messageLog.upsert({
      where: { id: "demo-nour-message" },
      create: {
        id: "demo-nour-message", companyId, storeId, orderId: pendingOrderId, templateId,
        kind: "CONFIRMATION", channel: "EMAIL", status: "SENT", recipientMasked: "c***@example.test",
        idempotencyKey: "demo-request-003-email", providerReference: "demo-mailpit-003",
        createdAt: date("2026-12-02T11:05:00Z"), sentAt: date("2026-12-02T11:05:00Z"),
      },
      update: {},
    });
    await tx.automationRule.upsert({
      where: { id: ruleId },
      create: {
        id: ruleId, companyId, storeId, name: "Demande de confirmation", trigger: "ORDER_CREATED",
        action: "SEND_CONFIRMATION", channel: "EMAIL",
      },
      update: {},
    });
    await tx.automationExecution.upsert({
      where: { id: "demo-nour-confirmation-execution" },
      create: {
        id: "demo-nour-confirmation-execution", companyId, storeId, orderId: pendingOrderId, ruleId,
        trigger: "ORDER_CREATED", action: "SEND_CONFIRMATION", status: "COMPLETED",
        createdAt: date("2026-12-02T11:05:00Z"), completedAt: date("2026-12-02T11:05:00Z"),
      },
      update: {},
    });
    await tx.backgroundJob.upsert({
      where: { id: "demo-nour-reminder-job" },
      create: {
        id: "demo-nour-reminder-job", companyId, storeId, orderId: pendingOrderId,
        type: "REMIND_CUSTOMER", idempotencyKey: "demo-reminder-003", runAt: date("2026-12-03T11:05:00Z"),
      },
      update: {},
    });
    await tx.notification.upsert({
      where: { id: "demo-nour-no-answer" },
      create: {
        id: "demo-nour-no-answer", companyId, orderId: "demo-nour-order-004", recipientMembershipId: merchantId,
        type: "ORDER_NO_ANSWER", idempotencyKey: "demo-no-answer-004",
      },
      update: {},
    });
    await tx.invitation.upsert({
      where: { id: "demo-nour-invitation" },
      create: {
        id: "demo-nour-invitation", companyId, invitedByMembershipId: merchantId, role: "AGENT",
        email: "nouvel-agent@boutique-nour.example.test", tokenHash: hash("demo-nour-revoked-invitation"),
        createdAt: date("2026-11-26T10:00:00Z"), expiresAt: date("2026-11-29T10:00:00Z"),
        revokedAt: date("2026-11-26T10:30:00Z"),
      },
      update: {},
    });
    const rifCustomer = "demo-rif-customer";
    await tx.customer.upsert({
      where: { id: rifCustomer },
      create: { id: rifCustomer, companyId: rif.companyId, name: "Aya El Mansouri", phone: "+212600000006" },
      update: {},
    });
    await tx.order.upsert({
      where: { id: "demo-rif-order" },
      create: {
        id: "demo-rif-order", companyId: rif.companyId, storeId: rif.storeId, customerId: rifCustomer,
        reference: "RIF-2026-001", shippingAddress: "17 rue de la Démonstration", shippingCity: "Tanger",
        codAmount: "210.00", items: { create: { id: "demo-rif-item", label: "Sac en toile", quantity: 2, unitPrice: "105.00" } },
      },
      update: {},
    });
  }, { timeout: 30000 });
  console.log("Données fictives de Boutique Nour et Atelier Rif chargées.");
}

seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
