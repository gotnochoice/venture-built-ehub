-- Member notes v1: a private note about each person for each weekly session (how they pitched, how they did, what to
-- follow up), a tick for "strategy session done", and a scoring card for the pitch and for Q&A (four criteria each, scored
-- 1 to 5) for every person from week 2. The leaderboard counts the ticks and the cards. Admin only: members never see
-- the notes or the cards. Safe to run again.
-- Until it runs, the Member notes page says it is not switched on yet.

CREATE TABLE IF NOT EXISTS member_week_notes (
  week_id UUID NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  strategy_done BOOLEAN NOT NULL DEFAULT FALSE,
  pitched BOOLEAN NOT NULL DEFAULT FALSE,
  pitch_card JSONB,                     -- four scores of 1 to 5, in the order of the pitch criteria
  qa_card JSONB,                        -- four scores of 1 to 5, in the order of the Q&A criteria
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (week_id, user_id)
);
ALTER TABLE member_week_notes ADD COLUMN IF NOT EXISTS strategy_done BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE member_week_notes ADD COLUMN IF NOT EXISTS pitched BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE member_week_notes ADD COLUMN IF NOT EXISTS pitch_card JSONB;
ALTER TABLE member_week_notes ADD COLUMN IF NOT EXISTS qa_card JSONB;
CREATE INDEX IF NOT EXISTS idx_member_week_notes_user ON member_week_notes (user_id);
