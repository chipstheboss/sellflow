-- CreateEnum
CREATE TYPE "CompanyStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('MERCHANT', 'AGENT');

-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('MAD');

-- CreateEnum
CREATE TYPE "ConfirmationStatus" AS ENUM ('TO_PROCESS', 'PENDING', 'CONFIRMED', 'CANCELLED', 'NO_ANSWER');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('NOT_SHIPPED', 'SHIPPED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'RETURNED');

-- CreateEnum
CREATE TYPE "CodStatus" AS ENUM ('NOT_COLLECTED', 'COLLECTED', 'PARTIALLY_PAID_OUT', 'PAID_OUT');

-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('MANUAL', 'CSV');

-- CreateEnum
CREATE TYPE "HistoryOrigin" AS ENUM ('MERCHANT', 'AGENT', 'CUSTOMER', 'SYSTEM');

-- CreateEnum
CREATE TYPE "HistoryEvent" AS ENUM ('CREATED', 'UPDATED', 'ASSIGNED', 'CONFIRMATION_CHANGED', 'DELIVERY_CHANGED', 'COLLECTION_RECORDED', 'PAYOUT_RECORDED', 'AUTOMATION_EXECUTED', 'DELIVERY_CORRECTED');

-- CreateEnum
CREATE TYPE "MessageChannel" AS ENUM ('SMS', 'EMAIL');

-- CreateEnum
CREATE TYPE "MessageKind" AS ENUM ('CONFIRMATION', 'REMINDER', 'THANK_YOU');

-- CreateEnum
CREATE TYPE "MessageStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED', 'UNCERTAIN');

-- CreateEnum
CREATE TYPE "AutomationTrigger" AS ENUM ('ORDER_CREATED', 'NO_ANSWER', 'ORDER_CONFIRMED', 'ORDER_CANCELLED', 'ORDER_DELIVERED');

-- CreateEnum
CREATE TYPE "AutomationAction" AS ENUM ('SEND_CONFIRMATION', 'SEND_REMINDER', 'ASSIGN_AGENT', 'CLOSE_NO_ANSWER', 'NOTIFY_MERCHANT', 'MARK_READY_TO_SHIP', 'SEND_THANK_YOU');

-- CreateEnum
CREATE TYPE "ExecutionStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ImportRowStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('ORDER_CONFIRMED', 'ORDER_CANCELLED', 'ORDER_NO_ANSWER', 'MESSAGE_FAILED');

-- CreateEnum
CREATE TYPE "BackgroundJobType" AS ENUM ('IMPORT_CSV', 'RUN_AUTOMATION', 'SEND_MESSAGE', 'REMIND_CUSTOMER', 'ASSIGN_AGENT');

-- CreateEnum
CREATE TYPE "BackgroundJobStatus" AS ENUM ('PENDING', 'PUBLISHED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "emailVerified" TIMESTAMPTZ(3),
    "image" TEXT,
    "isPlatformAdmin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "CompanyStatus" NOT NULL DEFAULT 'ACTIVE',
    "suspendedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "MembershipRole" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "invitedByMembershipId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "MembershipRole" NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "acceptedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Store" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "logoUrl" TEXT,
    "currency" "Currency" NOT NULL DEFAULT 'MAD',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "confirmationChannels" "MessageChannel"[] DEFAULT ARRAY['EMAIL']::"MessageChannel"[],
    "senderName" TEXT,
    "confirmationTtlMinutes" INTEGER NOT NULL DEFAULT 4320,
    "reminderDelayMinutes" INTEGER NOT NULL DEFAULT 1440,
    "takeoverDelayMinutes" INTEGER NOT NULL DEFAULT 2880,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Store_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "assignedToMembershipId" TEXT,
    "reference" TEXT NOT NULL,
    "externalReference" TEXT,
    "source" "OrderSource" NOT NULL DEFAULT 'MANUAL',
    "shippingAddress" TEXT NOT NULL,
    "shippingCity" TEXT NOT NULL,
    "internalNote" TEXT,
    "codAmount" DECIMAL(14,2) NOT NULL,
    "collectedAmount" DECIMAL(14,2),
    "collectedAt" TIMESTAMPTZ(3),
    "paidOutAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "confirmationStatus" "ConfirmationStatus" NOT NULL DEFAULT 'TO_PROCESS',
    "deliveryStatus" "DeliveryStatus" NOT NULL DEFAULT 'NOT_SHIPPED',
    "codStatus" "CodStatus" NOT NULL DEFAULT 'NOT_COLLECTED',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderHistory" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "actorMembershipId" TEXT,
    "event" "HistoryEvent" NOT NULL,
    "origin" "HistoryOrigin" NOT NULL,
    "previousConfirmation" "ConfirmationStatus",
    "nextConfirmation" "ConfirmationStatus",
    "previousDelivery" "DeliveryStatus",
    "nextDelivery" "DeliveryStatus",
    "previousCod" "CodStatus",
    "nextCod" "CodStatus",
    "note" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConfirmationToken" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "consumedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConfirmationToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageTemplate" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "channel" "MessageChannel" NOT NULL,
    "kind" "MessageKind" NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MessageTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "templateId" TEXT,
    "channel" "MessageChannel" NOT NULL,
    "kind" "MessageKind" NOT NULL,
    "status" "MessageStatus" NOT NULL DEFAULT 'QUEUED',
    "recipientMasked" TEXT NOT NULL,
    "providerReference" TEXT,
    "errorCode" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMPTZ(3),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MessageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationRule" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "trigger" "AutomationTrigger" NOT NULL,
    "action" "AutomationAction" NOT NULL,
    "channel" "MessageChannel",
    "delayMinutes" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AutomationRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationExecution" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "trigger" "AutomationTrigger" NOT NULL,
    "action" "AutomationAction" NOT NULL,
    "status" "ExecutionStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(3),
    "errorCode" TEXT,

    CONSTRAINT "AutomationExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Carrier" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "websiteUrl" TEXT,
    "trackingUrlTemplate" TEXT,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Carrier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shipment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "carrierId" TEXT NOT NULL,
    "trackingNumber" TEXT NOT NULL,
    "shippedAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Shipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payout" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "recordedByMembershipId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "paidAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportBatch" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "submittedByMembershipId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "ImportStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportRow" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "orderId" TEXT,
    "rowNumber" INTEGER NOT NULL,
    "status" "ImportRowStatus" NOT NULL DEFAULT 'PENDING',
    "externalReference" TEXT,
    "errorCode" TEXT,
    "payload" JSONB,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "recipientMembershipId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMPTZ(3),

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BackgroundJob" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "orderId" TEXT,
    "importBatchId" TEXT,
    "type" "BackgroundJobType" NOT NULL,
    "status" "BackgroundJobStatus" NOT NULL DEFAULT 'PENDING',
    "idempotencyKey" TEXT NOT NULL,
    "payload" JSONB,
    "runAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "leaseExpiresAt" TIMESTAMPTZ(3),
    "lastErrorCode" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "completedAt" TIMESTAMPTZ(3),

    CONSTRAINT "BackgroundJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Account_userId_idx" ON "Account"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Account_provider_providerAccountId_key" ON "Account"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expires_idx" ON "Session"("expires");

-- CreateIndex
CREATE UNIQUE INDEX "Company_slug_key" ON "Company"("slug");

-- CreateIndex
CREATE INDEX "Company_status_createdAt_idx" ON "Company"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Membership_userId_active_idx" ON "Membership"("userId", "active");

-- CreateIndex
CREATE INDEX "Membership_companyId_role_active_idx" ON "Membership"("companyId", "role", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_companyId_userId_key" ON "Membership"("companyId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_companyId_id_key" ON "Membership"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Invitation_tokenHash_key" ON "Invitation"("tokenHash");

-- CreateIndex
CREATE INDEX "Invitation_companyId_email_idx" ON "Invitation"("companyId", "email");

-- CreateIndex
CREATE INDEX "Invitation_expiresAt_idx" ON "Invitation"("expiresAt");

-- CreateIndex
CREATE INDEX "Store_companyId_active_name_idx" ON "Store"("companyId", "active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Store_companyId_id_key" ON "Store"("companyId", "id");

-- CreateIndex
CREATE INDEX "Customer_companyId_name_idx" ON "Customer"("companyId", "name");

-- CreateIndex
CREATE INDEX "Customer_companyId_phone_idx" ON "Customer"("companyId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_companyId_id_key" ON "Customer"("companyId", "id");

-- CreateIndex
CREATE INDEX "Order_companyId_createdAt_id_idx" ON "Order"("companyId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Order_companyId_storeId_createdAt_id_idx" ON "Order"("companyId", "storeId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Order_companyId_assignedToMembershipId_createdAt_idx" ON "Order"("companyId", "assignedToMembershipId", "createdAt");

-- CreateIndex
CREATE INDEX "Order_companyId_confirmationStatus_createdAt_idx" ON "Order"("companyId", "confirmationStatus", "createdAt");

-- CreateIndex
CREATE INDEX "Order_companyId_deliveryStatus_createdAt_idx" ON "Order"("companyId", "deliveryStatus", "createdAt");

-- CreateIndex
CREATE INDEX "Order_companyId_codStatus_createdAt_idx" ON "Order"("companyId", "codStatus", "createdAt");

-- CreateIndex
CREATE INDEX "Order_companyId_codAmount_id_idx" ON "Order"("companyId", "codAmount", "id");

-- CreateIndex
CREATE INDEX "Order_companyId_customerId_idx" ON "Order"("companyId", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_companyId_id_key" ON "Order"("companyId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Order_companyId_storeId_id_key" ON "Order"("companyId", "storeId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Order_companyId_reference_key" ON "Order"("companyId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "Order_companyId_storeId_externalReference_key" ON "Order"("companyId", "storeId", "externalReference");

-- CreateIndex
CREATE INDEX "OrderItem_companyId_orderId_idx" ON "OrderItem"("companyId", "orderId");

-- CreateIndex
CREATE INDEX "OrderHistory_companyId_orderId_createdAt_idx" ON "OrderHistory"("companyId", "orderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OrderHistory_companyId_orderId_idempotencyKey_key" ON "OrderHistory"("companyId", "orderId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "ConfirmationToken_tokenHash_key" ON "ConfirmationToken"("tokenHash");

-- CreateIndex
CREATE INDEX "ConfirmationToken_companyId_orderId_expiresAt_idx" ON "ConfirmationToken"("companyId", "orderId", "expiresAt");

-- CreateIndex
CREATE INDEX "ConfirmationToken_expiresAt_idx" ON "ConfirmationToken"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "MessageTemplate_companyId_storeId_id_key" ON "MessageTemplate"("companyId", "storeId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "MessageTemplate_companyId_storeId_channel_kind_key" ON "MessageTemplate"("companyId", "storeId", "channel", "kind");

-- CreateIndex
CREATE INDEX "MessageLog_companyId_storeId_createdAt_idx" ON "MessageLog"("companyId", "storeId", "createdAt");

-- CreateIndex
CREATE INDEX "MessageLog_companyId_orderId_createdAt_idx" ON "MessageLog"("companyId", "orderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MessageLog_companyId_idempotencyKey_key" ON "MessageLog"("companyId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "AutomationRule_companyId_storeId_trigger_active_idx" ON "AutomationRule"("companyId", "storeId", "trigger", "active");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationRule_companyId_storeId_id_key" ON "AutomationRule"("companyId", "storeId", "id");

-- CreateIndex
CREATE INDEX "AutomationExecution_companyId_orderId_createdAt_idx" ON "AutomationExecution"("companyId", "orderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationExecution_companyId_ruleId_orderId_trigger_key" ON "AutomationExecution"("companyId", "ruleId", "orderId", "trigger");

-- CreateIndex
CREATE UNIQUE INDEX "Carrier_companyId_storeId_id_key" ON "Carrier"("companyId", "storeId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Carrier_companyId_storeId_name_key" ON "Carrier"("companyId", "storeId", "name");

-- CreateIndex
CREATE INDEX "Shipment_companyId_storeId_shippedAt_idx" ON "Shipment"("companyId", "storeId", "shippedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Shipment_companyId_orderId_key" ON "Shipment"("companyId", "orderId");

-- CreateIndex
CREATE UNIQUE INDEX "Shipment_companyId_storeId_orderId_key" ON "Shipment"("companyId", "storeId", "orderId");

-- CreateIndex
CREATE UNIQUE INDEX "Shipment_companyId_storeId_carrierId_trackingNumber_key" ON "Shipment"("companyId", "storeId", "carrierId", "trackingNumber");

-- CreateIndex
CREATE INDEX "Payout_companyId_orderId_paidAt_idx" ON "Payout"("companyId", "orderId", "paidAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payout_companyId_reference_key" ON "Payout"("companyId", "reference");

-- CreateIndex
CREATE INDEX "ImportBatch_companyId_storeId_createdAt_idx" ON "ImportBatch"("companyId", "storeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ImportBatch_companyId_storeId_id_key" ON "ImportBatch"("companyId", "storeId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ImportBatch_companyId_storeId_idempotencyKey_key" ON "ImportBatch"("companyId", "storeId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "ImportRow_companyId_storeId_orderId_idx" ON "ImportRow"("companyId", "storeId", "orderId");

-- CreateIndex
CREATE UNIQUE INDEX "ImportRow_companyId_storeId_batchId_rowNumber_key" ON "ImportRow"("companyId", "storeId", "batchId", "rowNumber");

-- CreateIndex
CREATE INDEX "Notification_companyId_recipientMembershipId_readAt_created_idx" ON "Notification"("companyId", "recipientMembershipId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_companyId_orderId_idx" ON "Notification"("companyId", "orderId");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_companyId_recipientMembershipId_idempotencyKey_key" ON "Notification"("companyId", "recipientMembershipId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "BackgroundJob_status_runAt_id_idx" ON "BackgroundJob"("status", "runAt", "id");

-- CreateIndex
CREATE INDEX "BackgroundJob_status_leaseExpiresAt_id_idx" ON "BackgroundJob"("status", "leaseExpiresAt", "id");

-- CreateIndex
CREATE INDEX "BackgroundJob_companyId_orderId_idx" ON "BackgroundJob"("companyId", "orderId");

-- CreateIndex
CREATE INDEX "BackgroundJob_companyId_storeId_importBatchId_idx" ON "BackgroundJob"("companyId", "storeId", "importBatchId");

-- CreateIndex
CREATE UNIQUE INDEX "BackgroundJob_companyId_idempotencyKey_key" ON "BackgroundJob"("companyId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_companyId_invitedByMembershipId_fkey" FOREIGN KEY ("companyId", "invitedByMembershipId") REFERENCES "Membership"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Store" ADD CONSTRAINT "Store_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_companyId_storeId_fkey" FOREIGN KEY ("companyId", "storeId") REFERENCES "Store"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_companyId_customerId_fkey" FOREIGN KEY ("companyId", "customerId") REFERENCES "Customer"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_companyId_assignedToMembershipId_fkey" FOREIGN KEY ("companyId", "assignedToMembershipId") REFERENCES "Membership"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_companyId_orderId_fkey" FOREIGN KEY ("companyId", "orderId") REFERENCES "Order"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderHistory" ADD CONSTRAINT "OrderHistory_companyId_orderId_fkey" FOREIGN KEY ("companyId", "orderId") REFERENCES "Order"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderHistory" ADD CONSTRAINT "OrderHistory_companyId_actorMembershipId_fkey" FOREIGN KEY ("companyId", "actorMembershipId") REFERENCES "Membership"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConfirmationToken" ADD CONSTRAINT "ConfirmationToken_companyId_orderId_fkey" FOREIGN KEY ("companyId", "orderId") REFERENCES "Order"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageTemplate" ADD CONSTRAINT "MessageTemplate_companyId_storeId_fkey" FOREIGN KEY ("companyId", "storeId") REFERENCES "Store"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageLog" ADD CONSTRAINT "MessageLog_companyId_storeId_orderId_fkey" FOREIGN KEY ("companyId", "storeId", "orderId") REFERENCES "Order"("companyId", "storeId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageLog" ADD CONSTRAINT "MessageLog_companyId_storeId_templateId_fkey" FOREIGN KEY ("companyId", "storeId", "templateId") REFERENCES "MessageTemplate"("companyId", "storeId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationRule" ADD CONSTRAINT "AutomationRule_companyId_storeId_fkey" FOREIGN KEY ("companyId", "storeId") REFERENCES "Store"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecution" ADD CONSTRAINT "AutomationExecution_companyId_storeId_ruleId_fkey" FOREIGN KEY ("companyId", "storeId", "ruleId") REFERENCES "AutomationRule"("companyId", "storeId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecution" ADD CONSTRAINT "AutomationExecution_companyId_storeId_orderId_fkey" FOREIGN KEY ("companyId", "storeId", "orderId") REFERENCES "Order"("companyId", "storeId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Carrier" ADD CONSTRAINT "Carrier_companyId_storeId_fkey" FOREIGN KEY ("companyId", "storeId") REFERENCES "Store"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_companyId_storeId_orderId_fkey" FOREIGN KEY ("companyId", "storeId", "orderId") REFERENCES "Order"("companyId", "storeId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_companyId_storeId_carrierId_fkey" FOREIGN KEY ("companyId", "storeId", "carrierId") REFERENCES "Carrier"("companyId", "storeId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_companyId_orderId_fkey" FOREIGN KEY ("companyId", "orderId") REFERENCES "Order"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_companyId_recordedByMembershipId_fkey" FOREIGN KEY ("companyId", "recordedByMembershipId") REFERENCES "Membership"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_companyId_storeId_fkey" FOREIGN KEY ("companyId", "storeId") REFERENCES "Store"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_companyId_submittedByMembershipId_fkey" FOREIGN KEY ("companyId", "submittedByMembershipId") REFERENCES "Membership"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportRow" ADD CONSTRAINT "ImportRow_companyId_storeId_batchId_fkey" FOREIGN KEY ("companyId", "storeId", "batchId") REFERENCES "ImportBatch"("companyId", "storeId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportRow" ADD CONSTRAINT "ImportRow_companyId_storeId_orderId_fkey" FOREIGN KEY ("companyId", "storeId", "orderId") REFERENCES "Order"("companyId", "storeId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_companyId_orderId_fkey" FOREIGN KEY ("companyId", "orderId") REFERENCES "Order"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_companyId_recipientMembershipId_fkey" FOREIGN KEY ("companyId", "recipientMembershipId") REFERENCES "Membership"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackgroundJob" ADD CONSTRAINT "BackgroundJob_companyId_storeId_fkey" FOREIGN KEY ("companyId", "storeId") REFERENCES "Store"("companyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackgroundJob" ADD CONSTRAINT "BackgroundJob_companyId_storeId_orderId_fkey" FOREIGN KEY ("companyId", "storeId", "orderId") REFERENCES "Order"("companyId", "storeId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackgroundJob" ADD CONSTRAINT "BackgroundJob_companyId_storeId_importBatchId_fkey" FOREIGN KEY ("companyId", "storeId", "importBatchId") REFERENCES "ImportBatch"("companyId", "storeId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

