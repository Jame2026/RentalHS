-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('email', 'telegram', 'sms');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('invoice_issued', 'payment_reminder', 'overdue_notice', 'payment_received', 'contract_ending');

-- CreateEnum
CREATE TYPE "NotificationLogStatus" AS ENUM ('waiting', 'sent', 'failed');

-- CreateEnum
CREATE TYPE "NotificationRelatedType" AS ENUM ('invoice', 'payment', 'contract');

-- AlterTable
ALTER TABLE "tenants"
  ADD COLUMN "preferred_channel" "NotificationChannel",
  ADD COLUMN "telegram_chat_id" TEXT,
  ADD COLUMN "telegram_linked_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "notification_logs" (
  "id" TEXT NOT NULL,
  "property_id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "room_id" TEXT,
  "contract_id" TEXT,
  "type" "NotificationType" NOT NULL,
  "channel" "NotificationChannel" NOT NULL,
  "contact" TEXT NOT NULL,
  "language" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" "NotificationLogStatus" NOT NULL DEFAULT 'waiting',
  "failure_code" TEXT,
  "technical_error" TEXT,
  "related_type" "NotificationRelatedType",
  "related_id" TEXT,
  "event_key" TEXT NOT NULL,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "next_attempt_at" TIMESTAMP(3),
  "locked_at" TIMESTAMP(3),
  "locked_by" TEXT,
  "scheduled_at" TIMESTAMP(3),
  "sent_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notification_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_attempts" (
  "id" TEXT NOT NULL,
  "log_id" TEXT NOT NULL,
  "attempt_no" INTEGER NOT NULL,
  "channel" "NotificationChannel" NOT NULL,
  "contact" TEXT NOT NULL,
  "status" "NotificationLogStatus" NOT NULL DEFAULT 'waiting',
  "provider_message_id" TEXT,
  "error" TEXT,
  "attempted_by" TEXT,
  "attempted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notification_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "telegram_link_tokens" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "telegram_link_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "notification_logs_event_key_key" ON "notification_logs"("event_key");
CREATE INDEX "notification_logs_property_id_created_at_idx" ON "notification_logs"("property_id", "created_at" DESC);
CREATE INDEX "notification_logs_status_next_attempt_at_idx" ON "notification_logs"("status", "next_attempt_at");
CREATE INDEX "notification_logs_tenant_id_idx" ON "notification_logs"("tenant_id");
CREATE INDEX "notification_logs_type_status_channel_idx" ON "notification_logs"("type", "status", "channel");

-- CreateIndex
CREATE UNIQUE INDEX "notification_attempts_log_id_attempt_no_key" ON "notification_attempts"("log_id", "attempt_no");
CREATE INDEX "notification_attempts_log_id_attempted_at_idx" ON "notification_attempts"("log_id", "attempted_at");
CREATE INDEX "notification_attempts_attempted_by_idx" ON "notification_attempts"("attempted_by");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_link_tokens_token_hash_key" ON "telegram_link_tokens"("token_hash");
CREATE INDEX "telegram_link_tokens_tenant_id_idx" ON "telegram_link_tokens"("tenant_id");
CREATE INDEX "telegram_link_tokens_expires_at_idx" ON "telegram_link_tokens"("expires_at");

-- AddForeignKey
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_attempts" ADD CONSTRAINT "notification_attempts_log_id_fkey" FOREIGN KEY ("log_id") REFERENCES "notification_logs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification_attempts" ADD CONSTRAINT "notification_attempts_attempted_by_fkey" FOREIGN KEY ("attempted_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "telegram_link_tokens" ADD CONSTRAINT "telegram_link_tokens_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "telegram_link_tokens" ADD CONSTRAINT "telegram_link_tokens_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row Level Security (reusing existing scope functions)
ALTER TABLE "notification_logs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "notification_logs"
  USING (rhms_can_see("property_id"))
  WITH CHECK (rhms_can_see("property_id"));

ALTER TABLE "notification_attempts" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "notification_attempts"
  USING (EXISTS (
    SELECT 1 FROM "notification_logs" l
    WHERE l."id" = "log_id" AND rhms_can_see(l."property_id")
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM "notification_logs" l
    WHERE l."id" = "log_id" AND rhms_can_see(l."property_id")
  ));

ALTER TABLE "telegram_link_tokens" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "property_scope" ON "telegram_link_tokens"
  USING (rhms_tenant_visible("tenant_id"))
  WITH CHECK (rhms_tenant_visible("tenant_id"));
