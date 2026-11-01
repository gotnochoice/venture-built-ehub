-- Safety v1: reports, suspensions, moderation log. Safe to re-run.
-- The hub keeps working before this runs; Report buttons just say
-- "reporting isn't switched on yet" until it does.

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_reason TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_by UUID REFERENCES users(id) ON DELETE SET NULL;

-- One row per report. `evidence` is a snapshot taken when the report is
-- made (the messages or profile as they were), so it survives edits/deletes.
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID REFERENCES users(id) ON DELETE SET NULL,
  target_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES chapters(id) ON DELETE SET NULL,
  kind VARCHAR(20) NOT NULL,            -- profile | messages
  reason VARCHAR(40) NOT NULL,          -- harassment | inappropriate | spam | impersonation | safety | other
  details TEXT,
  evidence JSONB,
  status VARCHAR(20) NOT NULL DEFAULT 'open',   -- open | resolved | dismissed
  admin_note TEXT,
  resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reports_chapter_status ON reports (chapter_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_reporter_time ON reports (reporter_id, created_at DESC);

-- Every moderation action, who did it and when.
CREATE TABLE IF NOT EXISTS moderation_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(40) NOT NULL,          -- suspend | unsuspend | remove-photo | clear-profile | resolve | dismiss
  target_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  report_id UUID REFERENCES reports(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_moderation_log_target ON moderation_log (target_user_id, created_at DESC);

COMMIT;
