-- Weekly session notes v1: a private place for the team to jot down everything about each week (who pitched, what was
-- said, decisions, follow-ups). Admin only: members never see it. Safe to run again.
-- Until it runs, the Notes box in the admin Weekly plan says it is not switched on yet.

CREATE TABLE IF NOT EXISTS week_notes (
  week_id UUID PRIMARY KEY REFERENCES weeks(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
