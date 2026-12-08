-- Club learning path: a lesson can be tagged with a stage (ideation, problem, solution, validation, market, pitching).
-- Finishing the lessons of a stage earns that stage's badge on the member's dashboard. Safe to run again.
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS path_stage VARCHAR(16);
