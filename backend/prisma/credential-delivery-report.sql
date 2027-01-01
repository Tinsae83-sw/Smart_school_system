-- Additive schema change for public reports of undelivered login details.
-- Review and apply manually to a development database; do not use prisma db push.
CREATE TABLE IF NOT EXISTS credential_delivery_reports (
    report_id SERIAL PRIMARY KEY,
    application_id INT NOT NULL REFERENCES admission_applications(application_id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    recipient_role VARCHAR(20) NOT NULL,
    expected_email VARCHAR(150) NOT NULL,
    reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS credential_delivery_reports_application_reported_idx
    ON credential_delivery_reports (application_id, reported_at DESC);

CREATE INDEX IF NOT EXISTS credential_delivery_reports_user_reported_idx
    ON credential_delivery_reports (user_id, reported_at DESC);
