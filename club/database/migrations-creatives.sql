-- Run once in the Supabase SQL Editor (safe to run more than once).
-- IMPORTANT: run this BEFORE deploying the /creatives form, so the first
-- submission doesn't fail for the same reason the how_heard one did.
CREATE TABLE IF NOT EXISTS creative_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50) NOT NULL,

  creative_types TEXT[] NOT NULL, -- videography, graphic_design, motion_design, photography, other
  creative_types_other VARCHAR(255),
  portfolio_url VARCHAR(500) NOT NULL,

  stage VARCHAR(50) DEFAULT 'applied', -- applied, interview, accepted, rejected
  internal_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_creative_applications_stage ON creative_applications(stage);
CREATE INDEX IF NOT EXISTS idx_creative_applications_email ON creative_applications(email);
