-- Co-builder matching (Member Connections & Co-Founder Matching):
-- the engine's suggestions, and each member's opt-in for match emails.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS match_emails boolean;

CREATE TABLE IF NOT EXISTS match_suggestions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  peer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  reasons TEXT[] NOT NULL DEFAULT '{}',
  shown_at TIMESTAMPTZ,
  emailed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One suggestion per pair, so re-running the engine never spams a member.
CREATE UNIQUE INDEX IF NOT EXISTS match_suggestions_pair
  ON match_suggestions (user_id, peer_id);
CREATE INDEX IF NOT EXISTS match_suggestions_fresh
  ON match_suggestions (user_id, created_at DESC);
