-- Projects v1: any member (every pathway) can show projects on their profile.
-- Safe to re-run. The hub keeps working before this runs (Projects just
-- show "not switched on yet").

BEGIN;

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  summary VARCHAR(200),                 -- one line
  problem TEXT,                         -- the problem being explored
  building TEXT,                        -- what is being developed
  stage VARCHAR(20) NOT NULL DEFAULT 'exploring',
    -- exploring | idea | testing | prototype | product | launched
  links TEXT[],                         -- up to 3
  image_url VARCHAR(500),               -- optional cover, stored in Vercel Blob under projects/
  hidden_at TIMESTAMP,                  -- set by an admin after a report
  hidden_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects (owner_id);

-- Everyone on a project, including the owner (role = what they do on it).
CREATE TABLE IF NOT EXISTS project_members (
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(80),
  added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members (user_id);

COMMIT;
