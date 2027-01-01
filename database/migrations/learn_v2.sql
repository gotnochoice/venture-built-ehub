-- Learning levels (Learn → Prove → Get rewarded, restored server-side):
-- the placement check result lives on the member's profile, so the level
-- follows the member to any device and can move up with completions.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS learn_level text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS learn_placed_at timestamptz;
