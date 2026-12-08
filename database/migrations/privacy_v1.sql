-- Privacy v1: members choose how visible they are, and can block people.
-- Safe to re-run. Until it runs, everything behaves as before (and the
-- Privacy panel says it isn't switched on yet).

BEGIN;

-- One row per member who has changed anything. No row = the defaults below.
CREATE TABLE IF NOT EXISTS member_privacy (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  hide_from_directory BOOLEAN NOT NULL DEFAULT FALSE,   -- not in the directory, search or "who's interested" lists (people they're connected to still see them)
  limited_profile BOOLEAN NOT NULL DEFAULT FALSE,       -- people they're not connected to see only their name and pathway
  requests_from VARCHAR(10) NOT NULL DEFAULT 'everyone', -- who may send connection requests: everyone | chapter
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- blocker_id blocked blocked_id. Works both ways: neither sees nor contacts the other.
CREATE TABLE IF NOT EXISTS member_blocks (
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS idx_member_blocks_blocked ON member_blocks (blocked_id);

COMMIT;
