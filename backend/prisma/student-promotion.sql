BEGIN;

CREATE TABLE IF NOT EXISTS subject_final_grades (
  subject_final_grade_id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(student_id) ON DELETE RESTRICT,
  class_subject_id INTEGER NOT NULL REFERENCES class_subject(class_subject_id) ON DELETE RESTRICT,
  academic_year VARCHAR(20) NOT NULL,
  semester SMALLINT NOT NULL CHECK (semester IN (1, 2)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  component_snapshot JSONB NOT NULL,
  result DECIMAL(8,4) NOT NULL CHECK (result >= 0 AND result <= 100),
  status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED')),
  submitted_by INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  submitted_at TIMESTAMP(3),
  approved_by INTEGER REFERENCES users(user_id) ON DELETE RESTRICT,
  reviewed_by INTEGER REFERENCES users(user_id) ON DELETE RESTRICT,
  approved_at TIMESTAMP(3),
  reviewed_at TIMESTAMP(3),
  review_reason TEXT,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (student_id, class_subject_id, academic_year, semester, version)
);

CREATE INDEX IF NOT EXISTS subject_final_grades_review_idx
  ON subject_final_grades (status, academic_year, submitted_at);

CREATE INDEX IF NOT EXISTS subject_final_grades_student_year_idx
  ON subject_final_grades (student_id, academic_year, class_subject_id, semester, version);

CREATE TABLE IF NOT EXISTS student_promotion_requests (
  promotion_request_id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(student_id) ON DELETE RESTRICT,
  source_class_id INTEGER NOT NULL REFERENCES school_classes(class_id) ON DELETE RESTRICT,
  target_class_id INTEGER REFERENCES school_classes(class_id) ON DELETE RESTRICT,
  enrollment_history_id INTEGER REFERENCES student_enrollment_history(history_id) ON DELETE RESTRICT,
  request_type VARCHAR(20) NOT NULL CHECK (request_type IN ('PROMOTION', 'REPEAT')),
  source_grade SMALLINT NOT NULL CHECK (source_grade BETWEEN 9 AND 12),
  target_grade SMALLINT NOT NULL CHECK (target_grade BETWEEN 9 AND 12),
  source_academic_year VARCHAR(20) NOT NULL,
  target_academic_year VARCHAR(20) NOT NULL,
  target_stream VARCHAR(30),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING_APPROVAL'
    CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED')),
  submitted_snapshot JSONB NOT NULL,
  decision_snapshot JSONB,
  second_repeat_flag BOOLEAN NOT NULL DEFAULT FALSE,
  requested_by INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  reviewed_by INTEGER REFERENCES users(user_id) ON DELETE RESTRICT,
  submitted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP(3),
  decision_reason TEXT,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE student_promotion_requests
  DROP CONSTRAINT IF EXISTS student_promotion_requests_source_grade_check;
ALTER TABLE student_promotion_requests
  ADD CONSTRAINT student_promotion_requests_source_grade_check
  CHECK (source_grade BETWEEN 9 AND 12);
ALTER TABLE student_promotion_requests
  DROP CONSTRAINT IF EXISTS student_promotion_requests_status_check;
ALTER TABLE student_promotion_requests
  ADD CONSTRAINT student_promotion_requests_status_check
  CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED'));

CREATE INDEX IF NOT EXISTS student_promotion_requests_history_idx
  ON student_promotion_requests (student_id, source_academic_year, created_at);

CREATE INDEX IF NOT EXISTS student_promotion_requests_review_idx
  ON student_promotion_requests (status, submitted_at);

CREATE UNIQUE INDEX IF NOT EXISTS student_promotion_requests_one_pending_idx
  ON student_promotion_requests (student_id, source_academic_year)
  WHERE status = 'PENDING_APPROVAL';

COMMIT;
