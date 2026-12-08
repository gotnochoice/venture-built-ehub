-- Invite your co-founder: a cohort member invites their existing co-founder by email. The co-founder gets a limited account
-- (their project, messages, tools, opportunities) plus a short onboarding. Safe to run again.

CREATE TABLE IF NOT EXISTS cofounder_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  invited_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email VARCHAR(254) NOT NULL,
  first_name VARCHAR(100),
  token VARCHAR(64) NOT NULL UNIQUE,
  status VARCHAR(10) NOT NULL DEFAULT 'pending',     -- pending | accepted | revoked
  accepted_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  accepted_at TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_cofounder_invites_project ON cofounder_invites (project_id, status);
CREATE INDEX IF NOT EXISTS idx_cofounder_invites_inviter ON cofounder_invites (invited_by, created_at DESC);

CREATE TABLE IF NOT EXISTS cofounder_onboarding (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  role_title VARCHAR(80),
  bring VARCHAR(300),
  hours_per_week INT,
  equity_agreed BOOLEAN NOT NULL DEFAULT FALSE,       -- "we have agreed how we split equity and responsibilities"
  rules_agreed_at TIMESTAMP,
  completed_at TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
