ALTER TABLE "ptsa_representatives"
ADD COLUMN IF NOT EXISTS "notification_preferences" JSONB;
