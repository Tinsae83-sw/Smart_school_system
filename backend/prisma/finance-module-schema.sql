-- Module J: Finance, Budget & Procurement — additive schema changes only.
-- Safe to run on existing databases: creates new tables and adds nullable
-- columns. Does not drop or modify existing data.

-- Financial categories (income / expenditure)
CREATE TABLE IF NOT EXISTS financial_categories (
  category_id   SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  type          VARCHAR(20) NOT NULL,
  description   TEXT,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Annual budget proposals and approvals
CREATE TABLE IF NOT EXISTS annual_budgets (
  annual_budget_id SERIAL PRIMARY KEY,
  title            VARCHAR(200) NOT NULL,
  academic_year    VARCHAR(20) NOT NULL,
  status           VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  proposed_by      INTEGER NOT NULL,
  department_id    INTEGER,
  total_requested  NUMERIC(15,2) NOT NULL,
  total_approved   NUMERIC(15,2),
  submitted_at     TIMESTAMP(3),
  reviewed_by      INTEGER,
  reviewed_at      TIMESTAMP(3),
  review_comments  TEXT,
  created_at       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT annual_budgets_proposed_by_fkey FOREIGN KEY (proposed_by) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT annual_budgets_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT annual_budgets_department_id_fkey FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS budget_items (
  budget_item_id   SERIAL PRIMARY KEY,
  annual_budget_id INTEGER NOT NULL,
  category         VARCHAR(100) NOT NULL,
  description      TEXT,
  requested_amount NUMERIC(15,2) NOT NULL,
  approved_amount  NUMERIC(15,2),
  status           VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  created_at       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT budget_items_annual_budget_id_fkey FOREIGN KEY (annual_budget_id) REFERENCES annual_budgets(annual_budget_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS department_budgets (
  department_budget_id SERIAL PRIMARY KEY,
  annual_budget_id     INTEGER NOT NULL,
  department_id        INTEGER NOT NULL,
  department_name      VARCHAR(100) NOT NULL,
  allocated_amount     NUMERIC(15,2) NOT NULL,
  spent_amount         NUMERIC(15,2) NOT NULL DEFAULT 0,
  created_at           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT department_budgets_annual_budget_id_fkey FOREIGN KEY (annual_budget_id) REFERENCES annual_budgets(annual_budget_id) ON DELETE CASCADE,
  CONSTRAINT department_budgets_department_id_fkey FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE RESTRICT,
  CONSTRAINT department_budgets_annual_department_key UNIQUE (annual_budget_id, department_id)
);

-- Purchase request line items and approval audit trail
CREATE TABLE IF NOT EXISTS purchase_request_items (
  item_id             SERIAL PRIMARY KEY,
  purchase_request_id INTEGER NOT NULL,
  item_name           VARCHAR(200) NOT NULL,
  quantity            INTEGER NOT NULL,
  unit_price          NUMERIC(15,2) NOT NULL,
  total_price         NUMERIC(15,2) NOT NULL,
  created_at          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT purchase_request_items_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES purchase_requests(request_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS purchase_approvals (
  approval_id         SERIAL PRIMARY KEY,
  purchase_request_id INTEGER NOT NULL,
  approver_id         INTEGER NOT NULL,
  action              VARCHAR(20) NOT NULL,
  comments            TEXT,
  created_at          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT purchase_approvals_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES purchase_requests(request_id) ON DELETE CASCADE,
  CONSTRAINT purchase_approvals_approver_id_fkey FOREIGN KEY (approver_id) REFERENCES users(user_id) ON DELETE RESTRICT
);

-- Fee structures and student invoicing
CREATE TABLE IF NOT EXISTS fee_structures (
  fee_structure_id SERIAL PRIMARY KEY,
  name             VARCHAR(150) NOT NULL,
  fee_type         VARCHAR(50) NOT NULL,
  grade_level      INTEGER NOT NULL,
  academic_year    VARCHAR(20) NOT NULL,
  amount           NUMERIC(15,2) NOT NULL,
  currency         VARCHAR(3) NOT NULL DEFAULT 'ETB',
  description      TEXT,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS student_invoices (
  invoice_id       SERIAL PRIMARY KEY,
  invoice_number   VARCHAR(50) NOT NULL,
  student_id       INTEGER NOT NULL,
  academic_year    VARCHAR(20) NOT NULL,
  fee_structure_id INTEGER,
  description      TEXT,
  total_amount     NUMERIC(15,2) NOT NULL,
  paid_amount      NUMERIC(15,2) NOT NULL DEFAULT 0,
  status           VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
  due_date         DATE,
  issued_at        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT student_invoices_invoice_number_key UNIQUE (invoice_number),
  CONSTRAINT student_invoices_student_id_fkey FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE RESTRICT,
  CONSTRAINT student_invoices_fee_structure_id_fkey FOREIGN KEY (fee_structure_id) REFERENCES fee_structures(fee_structure_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS invoice_payments (
  invoice_payment_id SERIAL PRIMARY KEY,
  invoice_id         INTEGER NOT NULL,
  amount             NUMERIC(15,2) NOT NULL,
  payment_method     VARCHAR(50),
  reference          VARCHAR(100),
  received_by        INTEGER NOT NULL,
  paid_at            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT invoice_payments_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES student_invoices(invoice_id) ON DELETE CASCADE,
  CONSTRAINT invoice_payments_received_by_fkey FOREIGN KEY (received_by) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT invoice_payments_invoice_reference_key UNIQUE (invoice_id, reference)
);

-- Reconciliation history and financial audit trail
CREATE TABLE IF NOT EXISTS financial_reconciliations (
  reconciliation_id SERIAL PRIMARY KEY,
  title             VARCHAR(200),
  period_start      DATE NOT NULL,
  period_end        DATE NOT NULL,
  status            VARCHAR(30) NOT NULL DEFAULT 'COMPLETED',
  summary           JSONB NOT NULL,
  discrepancies     JSONB,
  created_by        INTEGER NOT NULL,
  created_at        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT financial_reconciliations_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS financial_audit_logs (
  audit_id    SERIAL PRIMARY KEY,
  user_id     INTEGER,
  action      VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id   INTEGER,
  details     JSONB,
  ip_address  VARCHAR(50),
  created_at  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT financial_audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL
);

-- Extend existing financial tables (all nullable / defaulted: non-breaking)
ALTER TABLE expenditures
  ADD COLUMN IF NOT EXISTS department VARCHAR(100),
  ADD COLUMN IF NOT EXISTS department_budget_id INTEGER,
  ADD COLUMN IF NOT EXISTS category_id INTEGER,
  ADD COLUMN IF NOT EXISTS transaction_reference VARCHAR(100),
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50),
  ADD COLUMN IF NOT EXISTS recorded_by INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'expenditures_department_budget_id_fkey') THEN
    ALTER TABLE expenditures ADD CONSTRAINT expenditures_department_budget_id_fkey
      FOREIGN KEY (department_budget_id) REFERENCES department_budgets(department_budget_id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'expenditures_category_id_fkey') THEN
    ALTER TABLE expenditures ADD CONSTRAINT expenditures_category_id_fkey
      FOREIGN KEY (category_id) REFERENCES financial_categories(category_id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'expenditures_recorded_by_fkey') THEN
    ALTER TABLE expenditures ADD CONSTRAINT expenditures_recorded_by_fkey
      FOREIGN KEY (recorded_by) REFERENCES users(user_id) ON DELETE SET NULL;
  END IF;
END $$;

ALTER TABLE income_transactions
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50),
  ADD COLUMN IF NOT EXISTS payer VARCHAR(200),
  ADD COLUMN IF NOT EXISTS category_id INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'income_transactions_category_id_fkey') THEN
    ALTER TABLE income_transactions ADD CONSTRAINT income_transactions_category_id_fkey
      FOREIGN KEY (category_id) REFERENCES financial_categories(category_id) ON DELETE SET NULL;
  END IF;
END $$;

ALTER TABLE purchase_requests
  ADD COLUMN IF NOT EXISTS department_id INTEGER,
  ADD COLUMN IF NOT EXISTS department_name VARCHAR(100),
  ADD COLUMN IF NOT EXISTS required_date DATE,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS processed_by INTEGER,
  ADD COLUMN IF NOT EXISTS processed_at TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS actual_cost NUMERIC(15,2),
  ADD COLUMN IF NOT EXISTS purchase_reference VARCHAR(100);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchase_requests_department_id_fkey') THEN
    ALTER TABLE purchase_requests ADD CONSTRAINT purchase_requests_department_id_fkey
      FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_annual_budgets_status ON annual_budgets(status);
CREATE INDEX IF NOT EXISTS idx_annual_budgets_year ON annual_budgets(academic_year);
CREATE INDEX IF NOT EXISTS idx_budget_items_budget ON budget_items(annual_budget_id);
CREATE INDEX IF NOT EXISTS idx_department_budgets_dept ON department_budgets(department_id);
CREATE INDEX IF NOT EXISTS idx_purchase_request_items_pr ON purchase_request_items(purchase_request_id);
CREATE INDEX IF NOT EXISTS idx_purchase_approvals_pr ON purchase_approvals(purchase_request_id);
CREATE INDEX IF NOT EXISTS idx_student_invoices_student ON student_invoices(student_id);
CREATE INDEX IF NOT EXISTS idx_student_invoices_status ON student_invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice ON invoice_payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_financial_audit_logs_entity ON financial_audit_logs(entity_type, entity_id);
