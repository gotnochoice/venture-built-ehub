-- Submission versions v1: every earlier version of a hand-in. A member can hand in a new version as many times as they
-- like; the submissions row holds the latest, and each version it replaces is kept here so the team can look back.
-- Safe to run again. Until it runs, resubmitting still works but earlier versions are not kept.

CREATE TABLE IF NOT EXISTS submission_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  content TEXT,
  file_url TEXT,
  status VARCHAR(30),
  handed_in_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS submission_versions_submission_idx ON submission_versions (submission_id, created_at);
