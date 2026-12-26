CREATE TABLE IF NOT EXISTS staff_qualification_evidence (
  evidence_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  document_type VARCHAR(50) NOT NULL,
  title VARCHAR(200) NOT NULL,
  field_of_study VARCHAR(150),
  institution VARCHAR(200),
  award_year INTEGER,
  storage_key VARCHAR(500) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size INTEGER NOT NULL,
  verification_status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  verified_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
  verified_at TIMESTAMP(3),
  rejection_reason TEXT,
  notes TEXT,
  is_current BOOLEAN NOT NULL DEFAULT TRUE,
  replaced_by INTEGER,
  replaced_at TIMESTAMP(3),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS staff_qualification_evidence_staff_status_idx
  ON staff_qualification_evidence (user_id, is_current, verification_status);

CREATE TABLE IF NOT EXISTS staff_role_change_requests (
  role_change_id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  from_role VARCHAR(30) NOT NULL,
  to_role VARCHAR(30) NOT NULL,
  reason TEXT NOT NULL,
  effective_date DATE NOT NULL,
  handover_notes TEXT,
  exception_reason TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING_ACKNOWLEDGEMENT'
    CHECK (status IN ('PENDING_ACKNOWLEDGEMENT', 'ACKNOWLEDGED', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED')),
  qualification_snapshot JSONB NOT NULL,
  duty_snapshot JSONB NOT NULL,
  requested_by INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  reviewed_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
  target_department VARCHAR(100),
  submitted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  acknowledged_at TIMESTAMP(3),
  reviewed_at TIMESTAMP(3),
  completed_at TIMESTAMP(3),
  rejection_reason VARCHAR(1000)
);

CREATE INDEX IF NOT EXISTS staff_role_change_user_status_idx
  ON staff_role_change_requests (user_id, status, effective_date);
CREATE INDEX IF NOT EXISTS staff_role_change_status_idx
  ON staff_role_change_requests (status, effective_date);

CREATE TABLE IF NOT EXISTS staff_role_change_duties (
  duty_id SERIAL PRIMARY KEY,
  role_change_id INTEGER NOT NULL REFERENCES staff_role_change_requests(role_change_id) ON DELETE CASCADE,
  duty_category VARCHAR(50) NOT NULL,
  duty_key VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  recipient_user_id INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING_ACKNOWLEDGEMENT'
    CHECK (status IN ('PENDING_ACKNOWLEDGEMENT', 'ACKNOWLEDGED', 'RELEASED', 'UNASSIGNED')),
  acknowledged_at TIMESTAMP(3),
  acknowledgement TEXT,
  reassigned BOOLEAN NOT NULL DEFAULT FALSE,
  reassignment_details JSONB
);

CREATE INDEX IF NOT EXISTS staff_role_change_duties_request_status_idx
  ON staff_role_change_duties (role_change_id, status);
CREATE INDEX IF NOT EXISTS staff_role_change_duties_recipient_status_idx
  ON staff_role_change_duties (recipient_user_id, status);
