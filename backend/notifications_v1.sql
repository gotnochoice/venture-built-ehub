-- Notification settings v1: which pop-ups a member wants, and a pause switch.
-- Safe to re-run. Until it runs, settings are kept in the member's browser only.

BEGIN;

CREATE TABLE IF NOT EXISTS notification_prefs (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  prefs JSONB NOT NULL DEFAULT '{}'::jsonb,   -- {messages, connections, announcements, feedback, replies, opportunities}: booleans
  paused_until TIMESTAMPTZ,                    -- NULL = not paused
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

COMMIT;
