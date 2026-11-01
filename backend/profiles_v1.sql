-- Profiles v1: richer, fully optional student profiles.
-- Safe to re-run. The hub keeps working before this runs (the new fields
-- just won't save or show until it does).
--
-- Already present and now used by the UI: bio, department, year_level,
-- profile_image_url (photo), skills, what_building, looking_for, stage,
-- availability, looking_for_role, open_to_co_build.

BEGIN;

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS interests TEXT[];            -- e.g. {Fintech, Healthcare}
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS looking_for_options TEXT[];  -- e.g. {Looking for a co-builder, Open to networking}
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS linkedin_url VARCHAR(300);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS website_url VARCHAR(300);

-- Every member gets a profile row, even if they never filled anything in.
INSERT INTO profiles (user_id)
SELECT u.id FROM users u
WHERE NOT EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = u.id);

-- Older saves could store literal "None"/"Nothing" placeholders; clear them
-- so empty really means empty.
UPDATE profiles SET what_building = NULL WHERE lower(trim(what_building)) IN ('none', 'nothing', 'n/a', 'na', '-', 'nil');
UPDATE profiles SET looking_for = NULL WHERE lower(trim(looking_for)) IN ('none', 'nothing', 'n/a', 'na', '-', 'nil');

CREATE INDEX IF NOT EXISTS idx_profiles_interests ON profiles USING GIN (interests);

COMMIT;
