-- Announcements v4: a question can pop up in front of members when they open the hub (like the checklist),
-- and can be marked "must answer". Safe to run again. Needs announce_v2.sql first.

ALTER TABLE announcements ADD COLUMN IF NOT EXISTS popup BOOLEAN NOT NULL DEFAULT FALSE;           -- show the question as a pop-up until it is answered
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS popup_required BOOLEAN NOT NULL DEFAULT FALSE;  -- the pop-up cannot be skipped
