-- Sessions registration v1: a registration link (for example a Luma event page) for a session or event, so members
-- and guests can register. Shown as a Register button on Events & sessions. Safe to run again.

ALTER TABLE sessions ADD COLUMN IF NOT EXISTS registration_url TEXT;
