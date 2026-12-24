ALTER TABLE "transcripts"
  ADD COLUMN IF NOT EXISTS "serial_number" VARCHAR(50),
  ADD COLUMN IF NOT EXISTS "issuer_user_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "issued_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "content_hash" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "snapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "missing_items" JSONB,
  ADD COLUMN IF NOT EXISTS "revoked_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "revocation_reason" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "transcripts_serial_number_uidx"
  ON "transcripts" ("serial_number")
  WHERE "serial_number" IS NOT NULL;
