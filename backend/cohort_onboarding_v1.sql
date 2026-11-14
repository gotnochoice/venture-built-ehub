-- Cohort onboarding checklist v1. Safe to re-run.
-- A cohort can require every member to finish the four-part checklist (profile, product, commitments,
-- expectation sheet) before they can use the rest of the hub. Turn it on per cohort in the admin (Cohorts page).
-- Until this runs, nothing is locked and the checklist does not show.

ALTER TABLE cohorts ADD COLUMN IF NOT EXISTS onboarding_required BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone VARCHAR(40);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS school VARCHAR(120);

CREATE TABLE IF NOT EXISTS cohort_onboarding (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  product JSONB NOT NULL DEFAULT '{}'::jsonb,        -- Part 2: the product
  commitments JSONB NOT NULL DEFAULT '{}'::jsonb,    -- Part 3: ticked commitments
  expectations JSONB NOT NULL DEFAULT '{}'::jsonb,   -- Part 4: the expectation sheet answers
  completed_at TIMESTAMP,
  waived_at TIMESTAMP,                               -- an admin let them in without finishing
  waived_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, cohort_id)
);
