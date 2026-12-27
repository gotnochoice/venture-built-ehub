-- Run once in the Supabase SQL Editor (safe to run more than once).
-- Adds the Campus Ambassador recruitment pipeline - see /campus-ambassador.
CREATE TABLE IF NOT EXISTS campus_ambassador_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50) NOT NULL,
  university VARCHAR(255) NOT NULL,
  department VARCHAR(255) NOT NULL,
  level VARCHAR(50) NOT NULL,

  why_you TEXT NOT NULL,
  growth_plan TEXT NOT NULL,
  reach TEXT,
  referred_by VARCHAR(255),
  linkedin_url VARCHAR(500),
  followed_socials BOOLEAN DEFAULT false,

  stage VARCHAR(50) DEFAULT 'applied',
  internal_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_campus_ambassador_applications_stage ON campus_ambassador_applications(stage);
CREATE INDEX IF NOT EXISTS idx_campus_ambassador_applications_email ON campus_ambassador_applications(email);
