-- Run once in the Supabase SQL Editor (safe to run more than once).
-- Safety net: if an application INSERT throws (e.g. a column the deployed
-- code expects doesn't exist yet), the raw submitted payload lands here
-- instead of being lost.
CREATE TABLE IF NOT EXISTS application_submission_failures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind VARCHAR(50) NOT NULL, -- campus-ambassador, club, cohort
  payload JSONB NOT NULL,
  error_message TEXT,
  stage VARCHAR(50) DEFAULT 'applied', -- 'applied' = unreviewed, 'accepted' = resolved/recovered
  internal_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_application_submission_failures_stage ON application_submission_failures(stage);
