-- "Open to work & volunteering" board v1: members can say they are open to work, volunteering, freelance
-- gigs or internships, plus a short note on what they can do. offering_at remembers WHEN they joined the
-- board so others can be told. Safe to re-run. The hub works without it (the profile section just isn't saved).

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS offering_options TEXT[];
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS offering_note TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS offering_at TIMESTAMP;
