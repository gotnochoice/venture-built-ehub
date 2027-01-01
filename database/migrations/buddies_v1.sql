-- Accountability buddies: two members paired to keep each other on track.
-- Opt-in lives on profiles; the pairing itself is one row for the pair.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS buddy_optin boolean;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS buddy_paired_at timestamptz;

CREATE TABLE IF NOT EXISTS accountability_buddies (
  id UUID PRIMARY KEY,
  a_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  b_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active',        -- active | ended
  nudged_at TIMESTAMPTZ,                        -- last nudge (one per day per pair)
  ended_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One active pair per member, from either side.
CREATE UNIQUE INDEX IF NOT EXISTS buddy_active_a ON accountability_buddies (a_id) WHERE status = 'active';
CREATE UNIQUE INDEX IF NOT EXISTS buddy_active_b ON accountability_buddies (b_id) WHERE status = 'active';
-- Never the same two people twice at once.
CREATE UNIQUE INDEX IF NOT EXISTS buddy_pair_unique
  ON accountability_buddies (LEAST(a_id, b_id), GREATEST(a_id, b_id)) WHERE status = 'active';
