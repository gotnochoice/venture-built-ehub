-- Announcements v2: an announcement can ask a multiple-choice question (for example a T-shirt size),
-- and every announcement can be emailed to members. Safe to run again.
-- Until it runs, announcements work as before: no question, no email.

ALTER TABLE announcements ADD COLUMN IF NOT EXISTS question VARCHAR(200);
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS options JSONB;            -- e.g. ["S","M","L","XL"]
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS email_requested BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS announcement_answers (
  announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice VARCHAR(60) NOT NULL,
  answered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (announcement_id, user_id)
);

-- Who has already been emailed which announcement, so nobody gets it twice.
CREATE TABLE IF NOT EXISTS announcement_emails (
  announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (announcement_id, user_id)
);
