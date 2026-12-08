-- Co-founder board (Cohort and Club members): post what you are building and who you need, and others raise a hand.
-- Safe to run again.

CREATE TABLE IF NOT EXISTS cofounder_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  headline VARCHAR(140) NOT NULL,                  -- "Building a farm-to-table delivery app"
  idea TEXT NOT NULL,                              -- what it is, in a few lines
  stage VARCHAR(12) NOT NULL DEFAULT 'idea',       -- idea | building | launched
  looking_for TEXT[] NOT NULL DEFAULT '{}',        -- technical | sales | design | product | operations | marketing | finance | other
  i_bring VARCHAR(240),                            -- what the poster brings
  commitment VARCHAR(12) NOT NULL DEFAULT 'part_time',   -- side | part_time | full_time
  status VARCHAR(8) NOT NULL DEFAULT 'open',       -- open | filled | closed
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_cofounder_posts_chapter ON cofounder_posts (chapter_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS cofounder_interests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES cofounder_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message VARCHAR(500),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_cofounder_interests_post ON cofounder_interests (post_id);
