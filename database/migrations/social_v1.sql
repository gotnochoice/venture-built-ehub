-- Social v1: remember when a member said they follow our LinkedIn / Instagram.
-- Self-reported (neither platform lets us check), optional, and a member can
-- undo it. Safe to re-run. Until it runs, the follow step still works in the
-- browser but nothing is saved to the profile.

BEGIN;

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS follows_linkedin_at TIMESTAMP;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS follows_instagram_at TIMESTAMP;

COMMIT;
