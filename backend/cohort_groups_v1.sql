-- Volunteer groups v1. Safe to re-run.
-- Lets an admin put each cohort member into a volunteer group (Design & Content, Events & Logistics, ...).
-- Until it runs, members' volunteer answers still save and show; assigning groups says it is not switched on.

ALTER TABLE cohort_onboarding ADD COLUMN IF NOT EXISTS volunteer_group VARCHAR(60);
