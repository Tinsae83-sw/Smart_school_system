-- Add meeting mode and online link to PTSA meetings.
-- Apply with: psql $DATABASE_URL -f prisma/ptsa-meeting-mode.sql

ALTER TABLE ptsa_meetings
  ADD COLUMN IF NOT EXISTS meeting_type VARCHAR(20) NOT NULL DEFAULT 'IN_PERSON',
  ADD COLUMN IF NOT EXISTS meeting_link VARCHAR(500);
