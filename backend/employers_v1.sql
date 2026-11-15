-- Employers and job posts v1: companies and people in the workspace can post paid jobs, internships,
-- volunteer roles and freelance gigs for student builders. Every post waits for the team to approve it
-- (unless the team has marked that employer as trusted). Safe to run again.
-- Until it runs, nobody can sign up as an employer and the Opportunities board works as before.

ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS pay_type VARCHAR(12);          -- paid | stipend | unpaid
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS pay_detail VARCHAR(120);       -- e.g. "NGN 50,000 a month"
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS hours VARCHAR(60);             -- e.g. "10 hours a week"
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS work_mode VARCHAR(10);         -- remote | onsite | hybrid
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS adults_only BOOLEAN DEFAULT FALSE;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS apply_email VARCHAR(200);
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS reject_note TEXT;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS decided_at TIMESTAMP;
-- status is now: pending (waiting for the team) | published | declined | archived

CREATE TABLE IF NOT EXISTS employer_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  company VARCHAR(160) NOT NULL,
  website TEXT,
  about TEXT,
  trusted BOOLEAN NOT NULL DEFAULT FALSE,     -- the team has checked them: their posts go live straight away
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_opportunities_posted_by ON opportunities (posted_by, created_at);
