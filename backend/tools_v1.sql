-- Build tools v1: a page of tools that help members build (free, free to start, or paid). The team adds
-- them; members can suggest more, and the team approves each suggestion. Safe to run again.
-- Until it runs, the Build tools page simply shows nothing.

CREATE TABLE IF NOT EXISTS tools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  category VARCHAR(30) NOT NULL,          -- design | no_code | code | ai | marketing | payments | hosting | data | productivity | other
  price VARCHAR(10) NOT NULL,             -- free | freemium | paid
  summary VARCHAR(240) NOT NULL,          -- one line: what it is good for
  price_note VARCHAR(160),                -- e.g. "Free plan has 3 projects"
  student_deal BOOLEAN NOT NULL DEFAULT FALSE,   -- has a student discount or credits
  link TEXT NOT NULL,                     -- http or https
  status VARCHAR(12) NOT NULL DEFAULT 'published',   -- published | pending (a member suggestion) | declined | archived
  suggested_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_tools_chapter ON tools (chapter_id, status, category);
