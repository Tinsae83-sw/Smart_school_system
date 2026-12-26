-- Academic administration schema additions (UC-60, UC-106, UC-18)
-- Safe to run on PostgreSQL 15+. Idempotent where possible.

CREATE TABLE IF NOT EXISTS "faculties" (
  "faculty_id"  SERIAL PRIMARY KEY,
  "name"        VARCHAR(150) NOT NULL,
  "code"        VARCHAR(20),
  "description" TEXT,
  "is_active"   BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "faculties_name_key" ON "faculties"("name");
CREATE UNIQUE INDEX IF NOT EXISTS "faculties_code_key" ON "faculties"("code");

ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "faculty_id" INTEGER;
DO $$ BEGIN
  ALTER TABLE "departments" ADD CONSTRAINT "departments_faculty_id_fkey"
    FOREIGN KEY ("faculty_id") REFERENCES "faculties"("faculty_id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS "departments_faculty_id_idx" ON "departments"("faculty_id");

CREATE TABLE IF NOT EXISTS "department_head_assignments" (
  "assignment_id" SERIAL PRIMARY KEY,
  "department_id" INTEGER NOT NULL,
  "dept_head_id"  INTEGER NOT NULL,
  "assigned_by"   INTEGER,
  "start_date"    DATE NOT NULL DEFAULT CURRENT_DATE,
  "end_date"      DATE,
  "status"        VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "department_head_assignments_department_id_fkey"
    FOREIGN KEY ("department_id") REFERENCES "departments"("department_id") ON DELETE CASCADE,
  CONSTRAINT "department_head_assignments_dept_head_id_fkey"
    FOREIGN KEY ("dept_head_id") REFERENCES "department_heads"("dept_head_id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "department_head_assignments_department_id_status_idx"
  ON "department_head_assignments"("department_id", "status");
CREATE INDEX IF NOT EXISTS "department_head_assignments_dept_head_id_idx"
  ON "department_head_assignments"("dept_head_id");

CREATE TABLE IF NOT EXISTS "course_assignment_requests" (
  "request_id"            SERIAL PRIMARY KEY,
  "teacher_id"            INTEGER NOT NULL,
  "class_id"              INTEGER NOT NULL,
  "subject_id"            INTEGER NOT NULL,
  "academic_year"         VARCHAR(20) NOT NULL,
  "credit_hour"           INTEGER NOT NULL DEFAULT 3,
  "status"                VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  "qualification_warning" VARCHAR(500),
  "requested_by"          INTEGER NOT NULL,
  "requested_by_role"     VARCHAR(30),
  "reviewed_by"           INTEGER,
  "review_reason"         TEXT,
  "reviewed_at"           TIMESTAMP(3),
  "class_subject_id"      INTEGER,
  "created_at"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "course_assignment_requests_teacher_id_fkey"
    FOREIGN KEY ("teacher_id") REFERENCES "teachers"("teacher_id") ON DELETE CASCADE,
  CONSTRAINT "course_assignment_requests_class_id_fkey"
    FOREIGN KEY ("class_id") REFERENCES "school_classes"("class_id") ON DELETE CASCADE,
  CONSTRAINT "course_assignment_requests_subject_id_fkey"
    FOREIGN KEY ("subject_id") REFERENCES "subjects"("subject_id") ON DELETE CASCADE,
  CONSTRAINT "course_assignment_requests_class_subject_id_fkey"
    FOREIGN KEY ("class_subject_id") REFERENCES "class_subject"("class_subject_id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "course_assignment_requests_status_idx"
  ON "course_assignment_requests"("status");
CREATE INDEX IF NOT EXISTS "course_assignment_requests_teacher_id_idx"
  ON "course_assignment_requests"("teacher_id");
CREATE INDEX IF NOT EXISTS "course_assignment_requests_class_id_subject_id_idx"
  ON "course_assignment_requests"("class_id", "subject_id");

ALTER TABLE "school_classes" ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT TRUE;
