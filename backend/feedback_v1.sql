-- Feedback v1: members drop complaints, bugs and ideas from inside the hub; admins read them and mark them done.
-- Safe to re-run. Until it runs, the Feedback button tells members it is not switched on yet.

CREATE TABLE IF NOT EXISTS hub_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID REFERENCES chapters(id) ON DELETE SET NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,   -- empty when they chose to send it anonymously
  kind VARCHAR(12) NOT NULL,                              -- broken | idea | complaint | other
  body VARCHAR(1500) NOT NULL,
  page VARCHAR(60),                                       -- which page they were on, e.g. opportunities
  status VARCHAR(10) NOT NULL DEFAULT 'new',              -- new | seen | done
  admin_note TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_hub_feedback_chapter ON hub_feedback (chapter_id, status, created_at DESC);
