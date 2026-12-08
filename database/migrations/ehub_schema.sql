-- eHub schema (Phase 1+). Additive only — does not touch or replace any
-- table in database/migrations/schema.sql (events, progress_items, grants, etc. are
-- left alone; see docs/EHUB_REVIEW.md for why).
--
-- Run this against the same database as the marketing site (shared
-- `users` table). Safe to re-run: every statement is idempotent.

-- Every user belongs to a home chapter (campus). Nullable so existing
-- marketing-site accounts aren't broken by this migration.
ALTER TABLE users ADD COLUMN IF NOT EXISTS chapter_id UUID;
-- role already exists as VARCHAR(50) DEFAULT 'member' (see schema.sql).
-- eHub extends the allowed values to: community_member, cohort_member,
-- chapter_admin, super_admin, mentor. No column change needed, just
-- documenting the new values here since it's free text, not an enum.

-- Co-builder matching fields on the existing `profiles` table (see
-- schema.sql). Based on how YC Co-Founder Matching, Entrepreneur First,
-- and CoFoundersLab structure their own matching: time commitment and
-- stage are the strongest real-world signals, skill area works best as
-- a short fixed list rather than free text (docs/EHUB_REVIEW.md has
-- the research this is based on).
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS availability VARCHAR(50);
-- A few hours/week, Part-time, Full-time
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS stage VARCHAR(50);
-- idea, validating, building, has_users
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS looking_for_role VARCHAR(50);
-- Product, Design, Engineering, Sales & Marketing, Operations
-- (looking_for stays as free text for extra detail alongside this)
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS open_to_co_build BOOLEAN DEFAULT false;
-- explicit opt-in: only people who've turned this on show up as
-- available in the directory's "open to co-build" filter

CREATE TABLE IF NOT EXISTS universities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chapters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id UUID NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_users_chapter'
  ) THEN
    ALTER TABLE users ADD CONSTRAINT fk_users_chapter
      FOREIGN KEY (chapter_id) REFERENCES chapters(id);
  END IF;
END $$;

-- Resource Library fields on the existing `resources` table (see
-- schema.sql). That table already has title/description/type/file_url;
-- it's just missing chapter-scoping and a visibility tier, since every
-- other eHub resource is scoped and admin-controlled the same way.
ALTER TABLE resources ADD COLUMN IF NOT EXISTS chapter_id UUID REFERENCES chapters(id);
ALTER TABLE resources ADD COLUMN IF NOT EXISTS visibility VARCHAR(50) DEFAULT 'all';
-- all (every logged-in chapter member, community included) or
-- cohort (cohort_member/chapter_admin/super_admin only) - an admin
-- picks this per resource, e.g. a masterclass recording vs a public guide
CREATE INDEX IF NOT EXISTS idx_resources_chapter ON resources(chapter_id);

CREATE TABLE IF NOT EXISTS cohorts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  capacity INTEGER, -- nullable until the club decides a number
  status VARCHAR(50) DEFAULT 'applications_open', -- applications_open, running, graduated
  starts_on DATE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- The master curriculum. Chapters/cohorts never edit this directly —
-- a cohort gets its own copy by cloning these rows into `weeks`.
CREATE TABLE IF NOT EXISTS curriculum_weeks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_number INTEGER NOT NULL UNIQUE, -- 1-12, 99 = Grand Pitch
  title VARCHAR(255) NOT NULL,
  format VARCHAR(50) NOT NULL, -- masterclass, webinar, grand_pitch
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- A cohort's own instantiated copy of the curriculum, created by
-- cloning curriculum_weeks. This is what students actually see.
CREATE TABLE IF NOT EXISTS weeks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL,
  title VARCHAR(255) NOT NULL,
  format VARCHAR(50) NOT NULL, -- masterclass, webinar, grand_pitch
  prep_material TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(cohort_id, week_number)
);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_id UUID REFERENCES weeks(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES chapters(id), -- set when scope = chapter
  cohort_id UUID REFERENCES cohorts(id),   -- set when scope = chapter
  format VARCHAR(50) NOT NULL, -- masterclass, webinar
  scope VARCHAR(50) NOT NULL,  -- chapter (in person), network (online, open)
  title VARCHAR(255) NOT NULL,
  starts_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP,
  location VARCHAR(255),
  meeting_link VARCHAR(500),
  recording_url VARCHAR(500),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rsvps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(50) DEFAULT 'going', -- going, waitlist, cancelled
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(session_id, user_id)
);

CREATE TABLE IF NOT EXISTS attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  checked_in_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(session_id, user_id)
);

CREATE TABLE IF NOT EXISTS assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_id UUID NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  brief TEXT,
  template_url VARCHAR(500),
  pitch_section VARCHAR(100), -- Team, Problem, Solution, Market, Business model, Traction and economics, The ask
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ventures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
-- "My Venture" workspace fields - the student's own startup profile.
ALTER TABLE ventures ADD COLUMN IF NOT EXISTS tagline VARCHAR(255);
ALTER TABLE ventures ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE ventures ADD COLUMN IF NOT EXISTS stage VARCHAR(50);
-- idea, validating, building, has_users (same scale as profiles.stage)

CREATE TABLE IF NOT EXISTS venture_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venture_id UUID NOT NULL REFERENCES ventures(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(venture_id, user_id)
);

CREATE TABLE IF NOT EXISTS submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  venture_id UUID REFERENCES ventures(id),
  submitted_by UUID NOT NULL REFERENCES users(id),
  content TEXT,
  file_url VARCHAR(500),
  status VARCHAR(50) DEFAULT 'submitted', -- submitted, in_review, needs_revision, approved
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  reviewed_by UUID NOT NULL REFERENCES users(id), -- admin today; peer/mentor later without a schema change
  rubric_scores JSONB,
  comment TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(50) DEFAULT 'applied', -- applied, admitted, waitlisted, declined, graduated
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(cohort_id, user_id)
);
-- A student's own answer to "why do you want to join" on application.
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS answers TEXT;
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS decided_at TIMESTAMP;

CREATE TABLE IF NOT EXISTS connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT,
  status VARCHAR(50) DEFAULT 'pending', -- pending, accepted, declined
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(requester_id, recipient_id)
);

-- Phase 3 (schema designed now per the spec's full ERD, no endpoints yet)
CREATE TABLE IF NOT EXISTS pitch_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venture_id UUID NOT NULL REFERENCES ventures(id) ON DELETE CASCADE,
  cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  status VARCHAR(50) DEFAULT 'pending', -- pending, selected, finalist, not_this_round
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pitch_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pitch_entry_id UUID NOT NULL REFERENCES pitch_entries(id) ON DELETE CASCADE,
  scored_by UUID NOT NULL REFERENCES users(id),
  rubric_scores JSONB,
  comment TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_chapters_university ON chapters(university_id);
CREATE INDEX IF NOT EXISTS idx_cohorts_chapter ON cohorts(chapter_id);
CREATE INDEX IF NOT EXISTS idx_weeks_cohort ON weeks(cohort_id);
CREATE INDEX IF NOT EXISTS idx_sessions_week ON sessions(week_id);
CREATE INDEX IF NOT EXISTS idx_sessions_chapter ON sessions(chapter_id);
CREATE INDEX IF NOT EXISTS idx_rsvps_session ON rsvps(session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_session ON attendance(session_id);
CREATE INDEX IF NOT EXISTS idx_assignments_week ON assignments(week_id);
CREATE INDEX IF NOT EXISTS idx_submissions_assignment ON submissions(assignment_id);
CREATE INDEX IF NOT EXISTS idx_submissions_venture ON submissions(venture_id);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON submissions(status);
CREATE INDEX IF NOT EXISTS idx_reviews_submission ON reviews(submission_id);
CREATE INDEX IF NOT EXISTS idx_memberships_cohort ON memberships(cohort_id);
CREATE INDEX IF NOT EXISTS idx_memberships_user ON memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_users_chapter ON users(chapter_id);

-- Club/Cohort accountability loop, leaderboard, spotlight, and pods
-- (Member and Admin Plan, 25 Oct 2026). Club members are self-paced -
-- no weeks to hang a tracker on - so they log their own progress
-- instead of submitting graded assignments. This feeds the same
-- "journey" view as Cohort submissions, and both feed the leaderboard.
CREATE TABLE IF NOT EXISTS builder_log_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  milestone_type VARCHAR(50), -- validated_problem, talked_to_users, first_prototype, first_user, shipped, completed_resource, other
  evidence_url VARCHAR(500),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_builder_log_user ON builder_log_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_builder_log_created ON builder_log_entries(created_at);

-- Opt-in, not scored by venture size - effort only (Builder Log entries,
-- submissions, attendance). Computed on read from the tables above, not
-- stored, so there's no score to keep in sync.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS leaderboard_opt_in BOOLEAN DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_public BOOLEAN DEFAULT false;
-- reserved for the public /profile/x layer being considered separately -
-- not read or exposed anywhere yet.

-- Admin picks a member to feature on the website/social, tracks the
-- outreach, same idea as a content pipeline (picked -> contacted -> published).
CREATE TABLE IF NOT EXISTS spotlights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT,
  status VARCHAR(50) DEFAULT 'picked', -- picked, contacted, published
  picked_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_spotlights_status ON spotlights(status);

-- Small peer groups (4-6) for Club members, from the original spec's IA
-- (Network -> "Pods of 4-6 founders"), never built. Chapter-scoped;
-- admin assigns members for now (self-serve join can come later).
CREATE TABLE IF NOT EXISTS pods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS pod_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pod_id UUID NOT NULL REFERENCES pods(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(pod_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_pod_members_pod ON pod_members(pod_id);
CREATE INDEX IF NOT EXISTS idx_pod_members_user ON pod_members(user_id);

-- Announcements, and messaging between connected members / within a
-- pod (Member and Admin Plan, 25 Oct 2026).
CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id),
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  audience VARCHAR(50) DEFAULT 'all', -- all (everyone in chapter), cohort (cohort_member+ only)
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_announcements_chapter ON announcements(chapter_id);

-- Deliberately not a full chat system: a message has either a
-- recipient (a DM, only allowed between two people with an accepted
-- connection) or a pod (a shared pod thread), never both. No read
-- receipts, typing indicators, or attachments - a plain list that
-- refreshes on open is enough for this.
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id UUID REFERENCES users(id) ON DELETE CASCADE,
  pod_id UUID REFERENCES pods(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_messages_dm ON messages(sender_id, recipient_id);
CREATE INDEX IF NOT EXISTS idx_messages_recipient ON messages(recipient_id);
CREATE INDEX IF NOT EXISTS idx_messages_pod ON messages(pod_id);

-- Seed the master curriculum from EHUB_SPEC.md section 4. Safe to re-run.
INSERT INTO curriculum_weeks (week_number, title, format) VALUES
  (1,  'Kickoff and co-builders', 'masterclass'),
  (2,  'Problem validation', 'masterclass'),
  (3,  'Solution and MVP', 'masterclass'),
  (4,  'Founder: first version', 'webinar'),
  (5,  'Market sizing', 'masterclass'),
  (6,  'Operator: reading a market', 'webinar'),
  (7,  'Founder: first 10 customers', 'webinar'),
  (8,  'Business model and users', 'masterclass'),
  (9,  'Unit economics and models', 'masterclass'),
  (10, 'Fundraising 101', 'masterclass'),
  (11, 'Founder: how raising goes', 'webinar'),
  (12, 'Investor: pitch teardown', 'webinar'),
  (99, 'Grand Pitch', 'grand_pitch')
ON CONFLICT (week_number) DO NOTHING;
