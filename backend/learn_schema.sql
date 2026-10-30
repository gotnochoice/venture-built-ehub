-- The free, self-paced "Learn" track - open to everyone (Community
-- included), not gated like Curriculum. Ordered modules, each holding
-- a few resources (videos, guides, books). Completion is self-marked,
-- not admin-reviewed - that doesn't scale to an open tier, and it's
-- more honest about what "self-paced" means. Feeds the day-streak
-- shown on the dashboard, alongside Builder Log entries and session
-- attendance.
--
-- Deliberately NOT chapter-scoped, unlike Resources/Cohorts/Sessions -
-- this is shared, global content (YC Startup School talks, PG essays,
-- etc.) that every chapter should see the same copy of, not something
-- each campus maintains its own version of.
-- Additive only, safe to re-run.

CREATE TABLE IF NOT EXISTS learn_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_number INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- A resource attached to a module shows up inside that module on the
-- Learn page, for every chapter - unattached resources (learn_module_id
-- IS NULL) behave exactly as before, the existing flat per-chapter
-- Resources library is untouched.
ALTER TABLE resources ADD COLUMN IF NOT EXISTS learn_module_id UUID REFERENCES learn_modules(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS learn_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  learn_module_id UUID NOT NULL REFERENCES learn_modules(id) ON DELETE CASCADE,
  reflection TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, learn_module_id)
);
CREATE INDEX IF NOT EXISTS idx_learn_completions_user ON learn_completions(user_id);
