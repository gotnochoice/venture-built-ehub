-- Opportunity Board v1: internships, competitions, hackathons, fellowships,
-- calls for collaborators and more, posted by admins. Safe to re-run.
-- The hub keeps working before this runs; the board just shows empty.

BEGIN;

CREATE TABLE IF NOT EXISTS opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  posted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  title VARCHAR(200) NOT NULL,
  kind VARCHAR(20) NOT NULL,            -- internship | fellowship | competition | hackathon | grant | event | workshop | mentorship | collaboration | other
  organisation VARCHAR(200),
  description TEXT,
  link TEXT,                            -- where to apply / read more (http/https only)
  location VARCHAR(200),                -- e.g. "Remote", "Lagos", "OAU campus"
  deadline DATE,                        -- NULL = no fixed deadline
  status VARCHAR(20) NOT NULL DEFAULT 'published',   -- published | archived
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_opportunities_chapter ON opportunities (chapter_id, status, deadline);

COMMIT;
