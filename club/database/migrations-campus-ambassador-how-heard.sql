-- Run once in the Supabase SQL Editor (safe to run more than once).
-- Adds "Where did you hear about this?" to the Campus Ambassador form.
ALTER TABLE campus_ambassador_applications ADD COLUMN IF NOT EXISTS how_heard VARCHAR(50);
