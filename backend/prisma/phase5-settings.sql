CREATE TABLE IF NOT EXISTS "system_settings" (
  "key" VARCHAR(100) NOT NULL,
  "value" JSONB NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "updated_by" INTEGER,
  CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);

ALTER TABLE "otp_verifications"
  ADD COLUMN IF NOT EXISTS "otp_hash" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "used_at" TIMESTAMP(3);
