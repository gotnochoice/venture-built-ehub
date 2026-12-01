-- Member notes v1: a private note about each person for each weekly session (how they pitched, how they did, what to
-- follow up), plus two ticks the team sets for each person each week: "strategy session done" and "pitched 3 minutes".
-- The leaderboard counts the ticks. Admin only: members never see any of it. Safe to run again.
-- Until it runs, the Member notes page says it is not switched on yet.

CREATE TABLE IF NOT EXISTS member_week_notes (
  week_id UUID NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  strategy_done BOOLEAN NOT NULL DEFAULT FALSE,
  pitched BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (week_id, user_id)
);
ALTER TABLE member_week_notes ADD COLUMN IF NOT EXISTS strategy_done BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE member_week_notes ADD COLUMN IF NOT EXISTS pitched BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_member_week_notes_user ON member_week_notes (user_id);
