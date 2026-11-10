-- Investor and mentor access v1. Safe to re-run. Until it runs, none of this shows anywhere.
--
-- Members ask to be listed (after meeting a checklist and confirming they are 18 or over); an admin approves
-- each one. Investors and mentors apply, an admin approves them (they get the 'investor' or 'mentor' role and
-- see ONLY listed members). Intro requests go to the admin, who introduces people by hand.

CREATE TABLE IF NOT EXISTS investor_listings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(12) NOT NULL DEFAULT 'pending',      -- pending | approved | declined | withdrawn
  seeking TEXT[] NOT NULL DEFAULT '{}',               -- funding | mentorship
  pitch VARCHAR(300),                                 -- one line from the member
  is_adult BOOLEAN NOT NULL DEFAULT false,            -- member ticked "I am 18 or over"
  checklist JSONB,                                    -- what the hub saw when they asked (for the admin)
  admin_note TEXT,
  requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  decided_at TIMESTAMP,
  decided_by UUID REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_investor_listings_status ON investor_listings (status);

CREATE TABLE IF NOT EXISTS partner_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(10) NOT NULL,                          -- investor | mentor
  organisation VARCHAR(200),
  title VARCHAR(200),
  website VARCHAR(300),
  focus TEXT,                                         -- sectors and stages they care about
  why TEXT,
  status VARCHAR(10) NOT NULL DEFAULT 'pending',      -- pending | approved | declined
  admin_note TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  decided_at TIMESTAMP,
  decided_by UUID REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_partner_applications_status ON partner_applications (status);
CREATE INDEX IF NOT EXISTS idx_partner_applications_user ON partner_applications (user_id);

CREATE TABLE IF NOT EXISTS partner_intro_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note VARCHAR(600),
  status VARCHAR(12) NOT NULL DEFAULT 'pending',      -- pending | introduced | declined
  admin_note TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  decided_at TIMESTAMP,
  decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (partner_id, member_id)
);
CREATE INDEX IF NOT EXISTS idx_partner_intro_status ON partner_intro_requests (status, created_at);
