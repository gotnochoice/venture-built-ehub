-- Who withdrew, when and why. Safe to re-run.
-- When someone leaves the Club or a Cohort (they leave themselves, or an admin moves them), their old
-- membership is kept as history marked 'withdrawn'. These columns record WHEN, BY WHOM and an optional note.
--   withdrawn_by = the person themselves  -> they left on their own
--   withdrawn_by = an admin               -> an admin moved them
--   withdrawn_by empty                    -> it happened before we started recording
-- Until this runs, withdrawals still work; the admin list just can't say who did it.

ALTER TABLE memberships ADD COLUMN IF NOT EXISTS withdrawn_at TIMESTAMP;
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS withdrawn_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS withdrawn_note VARCHAR(300);

-- Earlier withdrawals: use the decision date as the best guess for when.
UPDATE memberships SET withdrawn_at = COALESCE(decided_at, created_at) WHERE status = 'withdrawn' AND withdrawn_at IS NULL;
