-- Announcements v3: automatic "what's new" updates (new session, assignment, job, opportunity, tool) that show in
-- Announcements and are emailed. An update can be for one cohort only, can link to the right page, and is posted
-- once only (ref). Safe to run again. Needs announce_v2.sql first.

ALTER TABLE announcements ADD COLUMN IF NOT EXISTS kind VARCHAR(20);                 -- announcement | session | assignment | job | opportunity | tool
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS link VARCHAR(300);                -- where the button goes, e.g. /events
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS cohort_id UUID REFERENCES cohorts(id) ON DELETE CASCADE;   -- only this cohort sees and gets it
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS ref VARCHAR(80);                  -- e.g. session:<id>, so the same thing is never announced twice
CREATE UNIQUE INDEX IF NOT EXISTS idx_announcements_ref ON announcements (ref) WHERE ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_announcement_emails_sent ON announcement_emails (sent_at);
