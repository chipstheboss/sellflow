BEGIN;
DROP INDEX public."MessageLog_one_reminder_per_channel";
CREATE UNIQUE INDEX "MessageLog_one_reminder_per_channel"
  ON public."MessageLog" ("companyId", "orderId", channel)
  WHERE kind = 'REMINDER' AND "idempotencyKey" NOT LIKE 'manual-resend:%';
COMMIT;
