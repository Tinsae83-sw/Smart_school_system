ALTER TABLE "students"
  ADD COLUMN IF NOT EXISTS "emergency_contact_first_name" VARCHAR(50),
  ADD COLUMN IF NOT EXISTS "emergency_contact_middle_name" VARCHAR(50),
  ADD COLUMN IF NOT EXISTS "emergency_contact_last_name" VARCHAR(50);
