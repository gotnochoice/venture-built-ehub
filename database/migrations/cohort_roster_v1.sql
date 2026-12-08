-- Cohort email list v1. Safe to re-run.
-- Paste a cohort's emails in the admin (Cohorts page). Anyone who signs up on the hub with one of those
-- emails is made a member of that cohort automatically, and anyone already on the hub is moved in straight away.
-- Until this runs, the email list card says so and sign-up works exactly as before.

CREATE TABLE IF NOT EXISTS cohort_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  email VARCHAR(254) NOT NULL,                       -- always lower case
  added_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  claimed_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  claimed_at TIMESTAMP,
  UNIQUE (cohort_id, email)
);
CREATE INDEX IF NOT EXISTS idx_cohort_invites_email ON cohort_invites (email) WHERE claimed_at IS NULL;
