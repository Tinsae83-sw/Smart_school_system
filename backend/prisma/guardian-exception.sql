-- Guardian exception path for Registrar-only admissions where no guardian is available.
-- Additive migration: all existing rows default to no_guardian_available = FALSE.
-- Do NOT run automatically against a live database. Review and apply to development first.

ALTER TABLE admission_applications
  ADD COLUMN IF NOT EXISTS no_guardian_available BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS guardian_exception_reason VARCHAR(40),
  ADD COLUMN IF NOT EXISTS guardian_exception_note TEXT,
  ADD COLUMN IF NOT EXISTS guardian_exception_staff_contact VARCHAR(150),
  ADD COLUMN IF NOT EXISTS guardian_exception_approved BOOLEAN,
  ADD COLUMN IF NOT EXISTS guardian_exception_approved_by INT,
  ADD COLUMN IF NOT EXISTS guardian_exception_approved_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_admission_applications_no_guardian
  ON admission_applications(no_guardian_available)
  WHERE no_guardian_available = TRUE;
