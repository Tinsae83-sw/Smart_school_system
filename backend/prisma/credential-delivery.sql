-- Additive SQL migration for persistent credential delivery tracking & safe fallback.
-- DO NOT run `prisma db push`. Review and apply manually to a development database.

CREATE TABLE IF NOT EXISTS credential_deliveries (
    delivery_id              SERIAL PRIMARY KEY,
    user_id                  INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    role                     VARCHAR(40) NOT NULL,
    email                    VARCHAR(100) NOT NULL,
    channel                  VARCHAR(20) NOT NULL DEFAULT 'EMAIL',
    status                   VARCHAR(20) NOT NULL, -- 'SENT' | 'FAILED'
    reason                   TEXT,
    attempted_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    attempted_by             INT REFERENCES users(user_id) ON DELETE SET NULL,
    temp_password_viewed_at  TIMESTAMPTZ,
    temp_password_viewed_by  INT REFERENCES users(user_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_credential_deliveries_user_id
    ON credential_deliveries(user_id, attempted_at DESC);

CREATE INDEX IF NOT EXISTS idx_credential_deliveries_status
    ON credential_deliveries(status);

-- Encrypted temporary password (AES-256-GCM) so resend can reuse the current
-- valid temp password and manual fallback can reveal it after a failed resend.
-- Cleared automatically when the user changes their password or it expires.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS temporary_password_encrypted TEXT;
