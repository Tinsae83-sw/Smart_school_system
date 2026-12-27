-- Principal eligibility, assessment scores, evidence documents, and term tracking.
-- Additive migration: existing Principal rows are preserved and marked 'NOT_ASSESSED'.
-- Do NOT run automatically against a live database. Review and apply to development first.

ALTER TABLE principals
  ADD COLUMN IF NOT EXISTS gender VARCHAR(20),
  ADD COLUMN IF NOT EXISTS date_of_birth DATE,
  ADD COLUMN IF NOT EXISTS age INT,
  ADD COLUMN IF NOT EXISTS experience_years INT,
  ADD COLUMN IF NOT EXISTS degree_type VARCHAR(40),
  ADD COLUMN IF NOT EXISTS leadership_commitment_signed BOOLEAN,
  ADD COLUMN IF NOT EXISTS leadership_commitment_target_date DATE,
  ADD COLUMN IF NOT EXISTS leadership_commitment_doc_path VARCHAR(255),
  ADD COLUMN IF NOT EXISTS career_rank VARCHAR(40),
  ADD COLUMN IF NOT EXISTS exception_area_type VARCHAR(40),
  ADD COLUMN IF NOT EXISTS exception_justification TEXT,
  ADD COLUMN IF NOT EXISTS exception_evidence_doc_path VARCHAR(255),
  ADD COLUMN IF NOT EXISTS appraisal_semesters JSONB,
  ADD COLUMN IF NOT EXISTS appraisal_average NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS test_score NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS improvement_plan_score NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS interview_score NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS final_score NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS is_top_ranked_confirmed BOOLEAN,
  ADD COLUMN IF NOT EXISTS selection_reference VARCHAR(100),
  ADD COLUMN IF NOT EXISTS selection_evidence_doc_path VARCHAR(255),
  ADD COLUMN IF NOT EXISTS term_end_date DATE,
  ADD COLUMN IF NOT EXISTS previous_teaching_grade VARCHAR(50),
  ADD COLUMN IF NOT EXISTS previous_benefits TEXT,
  ADD COLUMN IF NOT EXISTS eligibility_status VARCHAR(30) NOT NULL DEFAULT 'NOT_ASSESSED',
  ADD COLUMN IF NOT EXISTS eligibility_rules_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS assessed_at TIMESTAMP;

-- Ensure any existing records explicitly show 'NOT_ASSESSED' without deactivating them.
UPDATE principals
SET eligibility_status = 'NOT_ASSESSED'
WHERE eligibility_status IS NULL;

CREATE INDEX IF NOT EXISTS idx_principals_eligibility_status ON principals(eligibility_status);
CREATE INDEX IF NOT EXISTS idx_principals_term_end_date ON principals(term_end_date);
