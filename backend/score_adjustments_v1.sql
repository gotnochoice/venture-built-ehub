-- Cohort leaderboard v1: points an admin awards by hand (for example for pitching 3 minutes at a session, doing the
-- weekly 20-minute strategy session, or a bonus or penalty), with a reason. Safe to run again.
-- Until it runs, the Cohort leaderboard still works from sessions, assignments, check-ins and the Builder Log;
-- the "Add points" box just says it is not switched on yet.

CREATE TABLE IF NOT EXISTS score_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(12) NOT NULL DEFAULT 'bonus',          -- pitch | strategy | bonus | penalty
  points INTEGER NOT NULL,                            -- can be negative
  reason VARCHAR(200),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_score_adjustments_cohort ON score_adjustments (cohort_id, user_id);
