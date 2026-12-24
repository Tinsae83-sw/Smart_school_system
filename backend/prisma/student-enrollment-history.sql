CREATE TABLE IF NOT EXISTS "student_enrollment_history" (
  "history_id" SERIAL PRIMARY KEY,
  "student_id" INTEGER NOT NULL,
  "class_id" INTEGER,
  "status" VARCHAR(20) NOT NULL,
  "reason" TEXT,
  "start_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "end_date" TIMESTAMP(3),
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "student_enrollment_history_student_fk"
    FOREIGN KEY ("student_id") REFERENCES "students"("student_id") ON DELETE CASCADE,
  CONSTRAINT "student_enrollment_history_class_fk"
    FOREIGN KEY ("class_id") REFERENCES "school_classes"("class_id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "student_enrollment_history_student_status_idx"
  ON "student_enrollment_history" ("student_id", "status");
CREATE INDEX IF NOT EXISTS "student_enrollment_history_class_idx"
  ON "student_enrollment_history" ("class_id");
