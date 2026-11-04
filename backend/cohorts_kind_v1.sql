-- Cohorts: kind. Safe to re-run; changes nothing if the column already exists (it does on the live site).
-- The hub tells a real Cohort apart from the self-paced Club Track by this column:
--   'program'    a normal Cohort with a schedule
--   'club_track' the Club's self-paced track
-- It was added to the live database by hand at some point and was missing from the repo, so a
-- fresh database built from these files would fail on Club admissions without it.

BEGIN;
ALTER TABLE cohorts ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'program';
COMMIT;
