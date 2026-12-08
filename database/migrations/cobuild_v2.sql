-- Co-builders board v2: a real post instead of vague ticks. Safe to re-run.
-- A member is on the board when they have written what they are building AND who they need.
-- These four extra fields are optional but shown on the card. The hub works without this file (the
-- extra fields are simply not saved or shown until it runs).

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cb_bring VARCHAR(200);   -- what they bring to the team
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cb_hours VARCHAR(30);    -- time they can give
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cb_terms VARCHAR(30);    -- equity | paid | unpaid | open to discuss
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cb_mode  VARCHAR(20);    -- remote | in person | either

-- Anyone listed under the old, vague rules is taken off the board until they write their post.
-- (They get a notification asking them to.) When they finish, they join the board again as new.
UPDATE profiles
SET wanted_at = NULL
WHERE wanted_at IS NOT NULL
  AND (COALESCE(what_building, '') = '' OR COALESCE(looking_for_role, '') = '');
