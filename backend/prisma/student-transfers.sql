CREATE TABLE IF NOT EXISTS "student_transfers" (
  "transfer_id" SERIAL PRIMARY KEY,
  "student_id" INTEGER NOT NULL,
  "certificate_number" VARCHAR(50) NOT NULL UNIQUE,
  "from_class_id" INTEGER,
  "to_school" VARCHAR(200),
  "reason" TEXT NOT NULL,
  "transfer_date" DATE NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'COMPLETED',
  "override_requested" BOOLEAN NOT NULL DEFAULT false,
  "override_reason" TEXT,
  "override_approved_by" INTEGER,
  "override_approved_at" TIMESTAMP(3),
  "pdf_url" TEXT,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "student_transfers_student_fk"
    FOREIGN KEY ("student_id") REFERENCES "students"("student_id") ON DELETE CASCADE,
  CONSTRAINT "student_transfers_from_class_fk"
    FOREIGN KEY ("from_class_id") REFERENCES "school_classes"("class_id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "student_transfers_student_idx"
  ON "student_transfers" ("student_id");
CREATE INDEX IF NOT EXISTS "student_transfers_transfer_date_idx"
  ON "student_transfers" ("transfer_date");
