-- Messaging v1: last seen / online status + read receipts.
-- Safe to re-run. The app keeps working before this runs (it just won't
-- show online status or unread counts until it does).

BEGIN;

-- When a member was last active in the hub (updated at most once a minute
-- while they have it open). Shown only to people they're connected with.
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMP;

-- When the recipient opened a direct message. Drives "Seen" and unread counts.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS read_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_messages_unread ON messages(recipient_id, sender_id) WHERE read_at IS NULL;

-- Existing DMs count as already read, so nobody opens the app to a wall of "unread".
UPDATE messages SET read_at = created_at WHERE recipient_id IS NOT NULL AND read_at IS NULL;

COMMIT;
