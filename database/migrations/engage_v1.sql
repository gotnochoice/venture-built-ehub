-- Engagement v1: the weekly check-in on the dashboard, cheers, and a log of emails we send
-- (weekly digest, nudges) so nobody gets the same one twice. Safe to re-run.
-- Until it runs, the "This week" card stays hidden and the digest and nudge buttons say so.

CREATE TABLE IF NOT EXISTS weekly_checkins (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_key VARCHAR(10) NOT NULL,                 -- e.g. 2026-W46
  body VARCHAR(200) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, week_key)
);
CREATE INDEX IF NOT EXISTS idx_weekly_checkins_week ON weekly_checkins (week_key, created_at);

CREATE TABLE IF NOT EXISTS weekly_cheers (
  week_key VARCHAR(10) NOT NULL,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cheerer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (week_key, author_id, cheerer_id)
);

CREATE TABLE IF NOT EXISTS engagement_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(20) NOT NULL,                     -- digest | nudge
  week_key VARCHAR(10) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, kind, week_key)
);
CREATE INDEX IF NOT EXISTS idx_engagement_emails_user ON engagement_emails (user_id, kind, created_at);
