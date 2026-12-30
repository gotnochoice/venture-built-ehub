-- Forum v2: users can edit their own messages (within 24 hours, see forum.js edit rule).
-- Adds the marker so the UI can show "edited".

ALTER TABLE forum_messages ADD COLUMN IF NOT EXISTS edited_at timestamptz;
