-- Onboarding v1: the welcome questions are compulsory. This remembers who has
-- finished them, on the account (not just the browser), so refreshing or
-- signing in again can't get around it. Safe to re-run.
--
-- Until it runs, the questions are still required for new sign-ups in that
-- session, but nobody is sent back to them later.
--
-- NOTE: nobody is marked as done here on purpose. Everyone who has not
-- answered the questions (including existing members and admins) will be asked
-- once, the next time they open the hub. If you would rather not ask existing
-- members, run this afterwards:
--   UPDATE profiles SET onboarded_at = NOW() WHERE onboarded_at IS NULL;

BEGIN;

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarded_at TIMESTAMP;

COMMIT;
