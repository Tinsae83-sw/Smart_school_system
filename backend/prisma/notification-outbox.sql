DO $$
BEGIN
  CREATE TYPE "NotificationUrgency" AS ENUM ('ROUTINE', 'IMPORTANT', 'URGENT');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
  CREATE TYPE "NotificationEmailStatus" AS ENUM ('PENDING', 'PROCESSING', 'RETRY', 'SENT', 'FAILED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

ALTER TABLE "notifications"
  ADD COLUMN IF NOT EXISTS "event_key" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "urgency" "NotificationUrgency" NOT NULL DEFAULT 'ROUTINE',
  ADD COLUMN IF NOT EXISTS "expires_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "link_url" TEXT,
  ADD COLUMN IF NOT EXISTS "dedupe_key" VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS "notifications_user_id_dedupe_key_key"
  ON "notifications"("user_id", "dedupe_key");
CREATE INDEX IF NOT EXISTS "notifications_event_key_expires_at_idx"
  ON "notifications"("event_key", "expires_at");

CREATE TABLE IF NOT EXISTS "notification_email_outbox" (
  "outbox_id" SERIAL NOT NULL,
  "notification_id" INTEGER,
  "recipient_user_id" INTEGER,
  "recipient_key" VARCHAR(255) NOT NULL,
  "recipient_email" VARCHAR(320) NOT NULL,
  "recipient_name" VARCHAR(200),
  "event_key" VARCHAR(100) NOT NULL,
  "dedupe_key" VARCHAR(255),
  "template_key" VARCHAR(100) NOT NULL,
  "template_data" JSONB NOT NULL,
  "language" VARCHAR(10) NOT NULL DEFAULT 'en',
  "urgency" "NotificationUrgency" NOT NULL DEFAULT 'ROUTINE',
  "status" "NotificationEmailStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  "next_retry_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "sent_at" TIMESTAMP(3),
  CONSTRAINT "notification_email_outbox_pkey" PRIMARY KEY ("outbox_id"),
  CONSTRAINT "notification_email_outbox_notification_id_fkey"
    FOREIGN KEY ("notification_id") REFERENCES "notifications"("notification_id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "notification_email_outbox_recipient_user_id_fkey"
    FOREIGN KEY ("recipient_user_id") REFERENCES "users"("user_id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "notification_email_outbox_notification_id_key"
  ON "notification_email_outbox"("notification_id");
CREATE UNIQUE INDEX IF NOT EXISTS "notification_email_outbox_recipient_key_dedupe_key_key"
  ON "notification_email_outbox"("recipient_key", "dedupe_key");
CREATE INDEX IF NOT EXISTS "notification_email_outbox_status_next_retry_at_idx"
  ON "notification_email_outbox"("status", "next_retry_at");
CREATE INDEX IF NOT EXISTS "notification_email_outbox_recipient_user_id_created_at_idx"
  ON "notification_email_outbox"("recipient_user_id", "created_at");
