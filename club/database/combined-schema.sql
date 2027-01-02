-- Combined, idempotent schema for Venture Built Club.
-- Safe to paste into the Supabase SQL Editor and run at any time, even on
-- a database that already has some or all of these tables/columns - every
-- statement uses IF NOT EXISTS / ADD COLUMN IF NOT EXISTS so nothing is
-- dropped or overwritten, and existing data is never touched.

-- Core Users table (Foundation for all pillars)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  role VARCHAR(50) DEFAULT 'member', -- member, admin
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User Profiles (Knowledge Gap pillar - understanding what people need)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  department VARCHAR(100),
  year_level VARCHAR(50), -- 100l, 200l, 300l, 400l, graduate
  skills TEXT[], -- Array of skills
  what_building TEXT, -- What venture are they building
  looking_for TEXT, -- What help they're looking for
  bio TEXT,
  profile_image_url VARCHAR(500),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Events (Knowledge Gap + Events pillar - Sessions, workshops)
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  event_type VARCHAR(50), -- session, workshop, meetup, pitch_day
  pillar VARCHAR(100), -- knowledge_gap, co_builders, events, grants, alumni
  start_date TIMESTAMP NOT NULL,
  end_date TIMESTAMP NOT NULL,
  location VARCHAR(255),
  is_online BOOLEAN DEFAULT false,
  meeting_link VARCHAR(500),
  capacity INTEGER,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Event RSVPs (Events pillar - tracking attendance)
CREATE TABLE IF NOT EXISTS event_rsvps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(50) DEFAULT 'registered', -- registered, attended, cancelled
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(event_id, user_id)
);

-- Resources (Knowledge Gap pillar - Session recordings, slides, guides)
CREATE TABLE IF NOT EXISTS resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  resource_type VARCHAR(50), -- recording, slide, guide, article, template
  pillar VARCHAR(100), -- which pillar it belongs to
  event_id UUID REFERENCES events(id) ON DELETE SET NULL, -- Optional link to event
  file_url VARCHAR(500),
  category VARCHAR(100),
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Co-Builder Requests (Co-Builders/eHub pillar - Matching & collaboration)
CREATE TABLE IF NOT EXISTS co_builder_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_type VARCHAR(50), -- seeking_help, offering_help, collaboration
  message TEXT,
  status VARCHAR(50) DEFAULT 'pending', -- pending, accepted, rejected, completed
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Progress Tracker (Knowledge Gap pillar - Track learning path)
CREATE TABLE IF NOT EXISTS progress_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  category VARCHAR(100), -- business_fundamentals, technical, market_research, etc
  order_index INTEGER,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  progress_item_id UUID NOT NULL REFERENCES progress_items(id) ON DELETE CASCADE,
  completed BOOLEAN DEFAULT false,
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, progress_item_id)
);

-- Grant Opportunities (Grants pillar - v1 is info only)
CREATE TABLE IF NOT EXISTS grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  amount_range VARCHAR(100),
  deadline DATE,
  external_url VARCHAR(500),
  is_active BOOLEAN DEFAULT true,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Alumni Network (Alumni pillar - v1 is basic directory)
CREATE TABLE IF NOT EXISTS alumni_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  graduation_year INTEGER,
  current_company VARCHAR(255),
  role_title VARCHAR(255),
  venture_outcome VARCHAR(255), -- Still building, Acquired, Closed, Pivoted, etc
  willing_to_mentor BOOLEAN DEFAULT false,
  contact_info TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Admin logs (For admin dashboard)
CREATE TABLE IF NOT EXISTS admin_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES users(id),
  action VARCHAR(255),
  resource_type VARCHAR(100),
  resource_id UUID,
  details JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Applications (recruitment pipeline - prospective members applying to join)
CREATE TABLE IF NOT EXISTS applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50) NOT NULL,
  department VARCHAR(100) NOT NULL,
  level VARCHAR(50) NOT NULL,

  who_are_you TEXT NOT NULL,
  what_building TEXT NOT NULL,
  startup_pull TEXT,
  persistent_problem TEXT NOT NULL,
  what_is_venture_built TEXT NOT NULL,
  cv_url VARCHAR(500) NOT NULL,
  pitch_deck_url VARCHAR(500),

  club_skills TEXT[],
  club_skills_other TEXT,
  builder_skills TEXT[],
  builder_skills_other TEXT,
  role_fit VARCHAR(50),
  role_fit_other TEXT,
  role_fit_reason TEXT NOT NULL,

  meeting_days TEXT[],
  meeting_time VARCHAR(100),
  can_commit_hours BOOLEAN,
  comfortable_pitching BOOLEAN,
  followed_socials BOOLEAN DEFAULT false,

  stage VARCHAR(50) DEFAULT 'applied', -- applied, interview, accepted, rejected
  internal_notes TEXT,

  -- Score Sheet: four 1-5 criteria an admin fills in while reviewing.
  -- Nullable - unscored applicants just show as "-" until someone scores them.
  score_idea SMALLINT CHECK (score_idea BETWEEN 1 AND 5),
  score_conviction SMALLINT CHECK (score_conviction BETWEEN 1 AND 5),
  score_commitment SMALLINT CHECK (score_commitment BETWEEN 1 AND 5),
  score_builder SMALLINT CHECK (score_builder BETWEEN 1 AND 5),
  score_notes TEXT,

  -- Decision: is this applicant going to the cohort? NULL = undecided, true = yes, false = no.
  -- Independent of scoring, so you can decide even if you never score.
  cohort_pick BOOLEAN,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Columns added after the table was first created on some deployments -
-- these two blocks are what actually need re-running against an older
-- database; CREATE TABLE IF NOT EXISTS above is a no-op once the table exists.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS score_idea SMALLINT CHECK (score_idea BETWEEN 1 AND 5);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS score_conviction SMALLINT CHECK (score_conviction BETWEEN 1 AND 5);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS score_commitment SMALLINT CHECK (score_commitment BETWEEN 1 AND 5);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS score_builder SMALLINT CHECK (score_builder BETWEEN 1 AND 5);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS score_notes TEXT;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS cohort_pick BOOLEAN;

-- Partner Inquiries (mentors, funders, and organizations wanting to get involved)
CREATE TABLE IF NOT EXISTS partner_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL,
  organization_name VARCHAR(255) NOT NULL,
  role_title VARCHAR(255) NOT NULL,

  help_types TEXT[] NOT NULL,
  help_types_other TEXT,

  needs_from_us TEXT[],
  needs_from_us_other TEXT,

  agreed_to_communications BOOLEAN NOT NULL DEFAULT false,
  agreed_to_data_storage BOOLEAN NOT NULL DEFAULT false,

  status VARCHAR(50) DEFAULT 'new', -- new, contacted, partnered, declined
  internal_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Team Applications (leadership roles: Head of Growth, Community Builder Head, Head of Hub)
CREATE TABLE IF NOT EXISTS team_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50) NOT NULL,
  department VARCHAR(100) NOT NULL,
  level VARCHAR(50) NOT NULL,
  referred_by VARCHAR(255),
  linkedin_url VARCHAR(500),

  role VARCHAR(50) NOT NULL, -- Head of Growth, Community Builder Head, Head of Hub
  led_before TEXT NOT NULL,
  why_role TEXT NOT NULL,
  first_month_plan TEXT NOT NULL,
  additional_info TEXT,
  cv_url VARCHAR(500) NOT NULL,

  stage VARCHAR(50) DEFAULT 'applied', -- applied, interview, accepted, rejected
  internal_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Mentor Applications (mentor network sign-ups)
CREATE TABLE IF NOT EXISTS mentor_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  role_title VARCHAR(255) NOT NULL,
  linkedin_url VARCHAR(500),

  built_or_backed TEXT NOT NULL,
  help_types TEXT[] NOT NULL,
  help_types_other TEXT,
  availability VARCHAR(255),
  something_else TEXT,
  sponsor_interest VARCHAR(50), -- Yes, Maybe later, No
  mentor_path VARCHAR(50), -- Started Building in School, Built Outside the Classroom

  stage VARCHAR(50) DEFAULT 'applied', -- applied, interview, accepted, rejected
  internal_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Club Applications (year-round, OAU students - separate from the
-- selective Cohort application above: a short form, reviewed within
-- a week per the Cohort/Club/Community strategy doc)
CREATE TABLE IF NOT EXISTS club_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50) NOT NULL,
  department VARCHAR(255) NOT NULL,
  level VARCHAR(50) NOT NULL, -- 100L, 200L, 300L, 400L, 500L, Masters, PhD
  group_fit VARCHAR(50) NOT NULL, -- builder, problem_spotter, business_owner, technical, curious
  focus TEXT NOT NULL, -- the problem they care about, or what they're building
  why TEXT NOT NULL,
  followed_socials BOOLEAN DEFAULT false,

  stage VARCHAR(50) DEFAULT 'applied', -- applied, interview, accepted, rejected
  internal_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Campus Ambassador Applications (recruiting one ambassador per campus to
-- bring Venture Built there - see /campus-ambassador)
CREATE TABLE IF NOT EXISTS campus_ambassador_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50) NOT NULL,
  university VARCHAR(255) NOT NULL,
  department VARCHAR(255) NOT NULL,
  level VARCHAR(50) NOT NULL, -- 100L, 200L, 300L, 400L, 500L, Masters, PhD

  why_you TEXT NOT NULL,
  growth_plan TEXT NOT NULL, -- how they'd bring/grow Venture Built on their campus
  how_heard VARCHAR(50), -- whatsapp_community, linkedin, instagram, x, friend, other
  reach TEXT, -- optional: communities, groups or socials they can tap into
  referred_by VARCHAR(255),
  linkedin_url VARCHAR(500),
  followed_socials BOOLEAN DEFAULT false,

  stage VARCHAR(50) DEFAULT 'applied', -- applied, interview, accepted, rejected
  internal_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Safety net: whenever an application's INSERT throws (e.g. a column the
-- deployed code expects doesn't exist in the database yet), the raw
-- submitted payload lands here instead of being lost, so a schema mismatch
-- costs a delay, not an applicant's data. stage reuses the admin board
-- convention: 'applied' = unreviewed, 'accepted' = resolved/recovered.
CREATE TABLE IF NOT EXISTS application_submission_failures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind VARCHAR(50) NOT NULL, -- campus-ambassador, club, cohort
  payload JSONB NOT NULL,
  error_message TEXT,
  stage VARCHAR(50) DEFAULT 'applied',
  internal_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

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

-- Indexes for performance (all safe to re-run)
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_events_start_date ON events(start_date);
CREATE INDEX IF NOT EXISTS idx_events_pillar ON events(pillar);
CREATE INDEX IF NOT EXISTS idx_event_rsvps_user_id ON event_rsvps(user_id);
CREATE INDEX IF NOT EXISTS idx_event_rsvps_event_id ON event_rsvps(event_id);
CREATE INDEX IF NOT EXISTS idx_co_builder_requests_status ON co_builder_requests(status);
CREATE INDEX IF NOT EXISTS idx_co_builder_requests_receiver ON co_builder_requests(receiver_id);
CREATE INDEX IF NOT EXISTS idx_resources_pillar ON resources(pillar);
CREATE INDEX IF NOT EXISTS idx_admin_logs_admin_id ON admin_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_applications_stage ON applications(stage);
CREATE INDEX IF NOT EXISTS idx_applications_email ON applications(email);
CREATE INDEX IF NOT EXISTS idx_partner_inquiries_status ON partner_inquiries(status);
CREATE INDEX IF NOT EXISTS idx_partner_inquiries_email ON partner_inquiries(email);
CREATE INDEX IF NOT EXISTS idx_team_applications_stage ON team_applications(stage);
CREATE INDEX IF NOT EXISTS idx_team_applications_email ON team_applications(email);
CREATE INDEX IF NOT EXISTS idx_mentor_applications_stage ON mentor_applications(stage);
CREATE INDEX IF NOT EXISTS idx_mentor_applications_email ON mentor_applications(email);
CREATE INDEX IF NOT EXISTS idx_campus_ambassador_applications_stage ON campus_ambassador_applications(stage);
CREATE INDEX IF NOT EXISTS idx_campus_ambassador_applications_email ON campus_ambassador_applications(email);
CREATE INDEX IF NOT EXISTS idx_application_submission_failures_stage ON application_submission_failures(stage);
CREATE INDEX IF NOT EXISTS idx_creative_applications_stage ON creative_applications(stage);
CREATE INDEX IF NOT EXISTS idx_creative_applications_email ON creative_applications(email);
CREATE INDEX IF NOT EXISTS idx_club_applications_stage ON club_applications(stage);
CREATE INDEX IF NOT EXISTS idx_club_applications_email ON club_applications(email);
