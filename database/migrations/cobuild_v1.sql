-- Co-builders wanted board v1: remembers WHEN each member joined the board, so other members can be
-- told when someone new joins. Safe to re-run. The hub works without it (the board still shows, ordered
-- by sign-up date, and the "someone joined" notification stays quiet).
--
-- Members already on the board are dated by their sign-up date, so nobody gets a flood of alerts.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS wanted_at TIMESTAMP;

UPDATE profiles p
SET wanted_at = u.created_at
FROM users u
WHERE u.id = p.user_id
  AND p.wanted_at IS NULL
  AND (
    p.open_to_co_build = true
    OR (p.looking_for_role IS NOT NULL AND p.looking_for_role <> '')
    OR p.looking_for_options && ARRAY[
      'Looking for a co-builder', 'Looking to join an existing project', 'Looking for a technical collaborator',
      'Looking for a business or product collaborator', 'Looking for a mentor',
      'Looking for a team member (not a co-founder)', 'Looking for help on a task or short project'
    ]::text[]
  );
