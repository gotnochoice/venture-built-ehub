-- =====================================================================================
-- VENTURE BUILT eHUB: THE WHOLE DATABASE IN ONE FILE
-- =====================================================================================
-- Paste ALL of this into the Supabase SQL Editor and run it. Safe to run again any time:
-- every step skips what already exists and nothing in it deletes members or their work.
--
-- PART 1  Tables and columns (every feature of the hub, in the right order)
-- PART 2  Starting content (learn videos, tools list, opportunities, Cohort 1 timetable and assignments)
--
-- NOT in this file, on purpose:
--   * The reset script (reset_members_v1.sql). It deletes every account. Never part of setup.
--   * The restore script (RESTORE_MEMBERS.sql). Only for recovering after a reset.
--   * schema.sql (the original base tables users, profiles, events...). Already in your database.
--   * Demo accounts.
-- Needs the original base tables to exist already (they do on your live database).
-- =====================================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- #####################  PART 1: TABLES AND COLUMNS  #####################

-- =====================================================================
-- 1. ehub_schema.sql: Core hub: chapters, cohorts, weeks, sessions, assignments, memberships, connections, pitches
-- =====================================================================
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

-- =====================================================================
-- 2. learn_schema.sql: Learn modules (the video library structure)
-- =====================================================================
-- The free, self-paced "Learn" track - open to everyone (Community
-- included), not gated like Curriculum. Ordered modules, each holding
-- a few resources (videos, guides, books). Completion is self-marked,
-- not admin-reviewed - that doesn't scale to an open tier, and it's
-- more honest about what "self-paced" means. Feeds the day-streak
-- shown on the dashboard, alongside Builder Log entries and session
-- attendance.
--
-- Deliberately NOT chapter-scoped, unlike Resources/Cohorts/Sessions -
-- this is shared, global content (YC Startup School talks, PG essays,
-- etc.) that every chapter should see the same copy of, not something
-- each campus maintains its own version of.
-- Additive only, safe to re-run.

CREATE TABLE IF NOT EXISTS learn_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_number INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- A resource attached to a module shows up inside that module on the
-- Learn page, for every chapter - unattached resources (learn_module_id
-- IS NULL) behave exactly as before, the existing flat per-chapter
-- Resources library is untouched.
ALTER TABLE resources ADD COLUMN IF NOT EXISTS learn_module_id UUID REFERENCES learn_modules(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS learn_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  learn_module_id UUID NOT NULL REFERENCES learn_modules(id) ON DELETE CASCADE,
  reflection TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, learn_module_id)
);
CREATE INDEX IF NOT EXISTS idx_learn_completions_user ON learn_completions(user_id);

-- =====================================================================
-- 3. profiles_v1.sql: Richer member profiles
-- =====================================================================
-- Profiles v1: richer, fully optional student profiles.
-- Safe to re-run. The hub keeps working before this runs (the new fields
-- just won't save or show until it does).
--
-- Already present and now used by the UI: bio, department, year_level,
-- profile_image_url (photo), skills, what_building, looking_for, stage,
-- availability, looking_for_role, open_to_co_build.

BEGIN;

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS interests TEXT[];            -- e.g. {Fintech, Healthcare}
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS looking_for_options TEXT[];  -- e.g. {Looking for a co-builder, Open to networking}
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS linkedin_url VARCHAR(300);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS website_url VARCHAR(300);

-- Every member gets a profile row, even if they never filled anything in.
INSERT INTO profiles (user_id)
SELECT u.id FROM users u
WHERE NOT EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = u.id);

-- Older saves could store literal "None"/"Nothing" placeholders; clear them
-- so empty really means empty.
UPDATE profiles SET what_building = NULL WHERE lower(trim(what_building)) IN ('none', 'nothing', 'n/a', 'na', '-', 'nil');
UPDATE profiles SET looking_for = NULL WHERE lower(trim(looking_for)) IN ('none', 'nothing', 'n/a', 'na', '-', 'nil');

CREATE INDEX IF NOT EXISTS idx_profiles_interests ON profiles USING GIN (interests);

COMMIT;

-- =====================================================================
-- 4. security_v1.sql: Login/sign-up rate limits, case-insensitive emails
-- =====================================================================
-- Security v1: slow down password guessing and sign-up spam, and make emails case-insensitive.
-- Safe to re-run. Until it runs, sign-in and sign-up work as before (just without the limits).

BEGIN;

-- One row per sign-in / sign-up / password-reset attempt. Used only to count recent tries.
CREATE TABLE IF NOT EXISTS auth_attempts (
  id BIGSERIAL PRIMARY KEY,
  kind VARCHAR(10) NOT NULL,          -- login | register | forgot
  email_key VARCHAR(255),             -- the email, lower-cased (NULL if none given)
  ip VARCHAR(64),
  ok BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_auth_attempts_email ON auth_attempts (kind, email_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_attempts_ip ON auth_attempts (kind, ip, created_at DESC);

-- "Ada@x.com" and "ada@x.com" are the same person: look emails up in lower case, quickly.
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));

COMMIT;

-- =====================================================================
-- 5. privacy_v1.sql: Privacy settings and blocking
-- =====================================================================
-- Privacy v1: members choose how visible they are, and can block people.
-- Safe to re-run. Until it runs, everything behaves as before (and the
-- Privacy panel says it isn't switched on yet).

BEGIN;

-- One row per member who has changed anything. No row = the defaults below.
CREATE TABLE IF NOT EXISTS member_privacy (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  hide_from_directory BOOLEAN NOT NULL DEFAULT FALSE,   -- not in the directory, search or "who's interested" lists (people they're connected to still see them)
  limited_profile BOOLEAN NOT NULL DEFAULT FALSE,       -- people they're not connected to see only their name and pathway
  requests_from VARCHAR(10) NOT NULL DEFAULT 'everyone', -- who may send connection requests: everyone | chapter
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- blocker_id blocked blocked_id. Works both ways: neither sees nor contacts the other.
CREATE TABLE IF NOT EXISTS member_blocks (
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS idx_member_blocks_blocked ON member_blocks (blocked_id);

COMMIT;

-- =====================================================================
-- 6. messaging_v1.sql: Direct messages: read receipts, last seen
-- =====================================================================
-- Messaging v1: last seen / online status + read receipts.
-- Safe to re-run. The app keeps working before this runs (it just won't
-- show online status or unread counts until it does).

BEGIN;

-- When a member was last active in the hub (updated at most once a minute
-- while they have it open). Shown only to people they're connected with.
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMP;

-- When the recipient opened a direct message. Drives "Seen" and unread counts.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS read_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_messages_unread ON messages(recipient_id, sender_id) WHERE read_at IS NULL;

-- Existing DMs count as already read, so nobody opens the app to a wall of "unread".
UPDATE messages SET read_at = created_at WHERE recipient_id IS NOT NULL AND read_at IS NULL;

COMMIT;

-- =====================================================================
-- 7. messaging_v2.sql: Message speed indexes
-- =====================================================================
-- Messaging v2: indexes for the chat list and thread views.
-- Safe to re-run. Run after messaging_v1.sql.
--
-- The conversation list asks "latest message between me and each person"
-- and "latest message in my pod", and threads load the newest 200
-- messages. These indexes let Postgres answer that by reading only those
-- rows instead of scanning every message, which keeps the 4-second chat
-- refresh cheap as the messages table grows.

CREATE INDEX IF NOT EXISTS idx_messages_dm_time  ON messages (sender_id, recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_pod_time ON messages (pod_id, created_at DESC) WHERE pod_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_connections_recipient ON connections (recipient_id, status);
CREATE INDEX IF NOT EXISTS idx_connections_requester ON connections (requester_id, status);

-- =====================================================================
-- 8. notifications_v1.sql: Notification settings
-- =====================================================================
-- Notification settings v1: which pop-ups a member wants, and a pause switch.
-- Safe to re-run. Until it runs, settings are kept in the member's browser only.

BEGIN;

CREATE TABLE IF NOT EXISTS notification_prefs (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  prefs JSONB NOT NULL DEFAULT '{}'::jsonb,   -- {messages, connections, announcements, feedback, replies, opportunities}: booleans
  paused_until TIMESTAMPTZ,                    -- NULL = not paused
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

COMMIT;

-- =====================================================================
-- 9. safety_v1.sql: Reports, suspensions, moderation log
-- =====================================================================
-- Safety v1: reports, suspensions, moderation log. Safe to re-run.
-- The hub keeps working before this runs; Report buttons just say
-- "reporting isn't switched on yet" until it does.

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_reason TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_by UUID REFERENCES users(id) ON DELETE SET NULL;

-- One row per report. `evidence` is a snapshot taken when the report is
-- made (the messages or profile as they were), so it survives edits/deletes.
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID REFERENCES users(id) ON DELETE SET NULL,
  target_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES chapters(id) ON DELETE SET NULL,
  kind VARCHAR(20) NOT NULL,            -- profile | messages
  reason VARCHAR(40) NOT NULL,          -- harassment | inappropriate | spam | impersonation | safety | other
  details TEXT,
  evidence JSONB,
  status VARCHAR(20) NOT NULL DEFAULT 'open',   -- open | resolved | dismissed
  admin_note TEXT,
  resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_reports_chapter_status ON reports (chapter_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_reporter_time ON reports (reporter_id, created_at DESC);

-- Every moderation action, who did it and when.
CREATE TABLE IF NOT EXISTS moderation_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(40) NOT NULL,          -- suspend | unsuspend | remove-photo | clear-profile | resolve | dismiss
  target_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  report_id UUID REFERENCES reports(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_moderation_log_target ON moderation_log (target_user_id, created_at DESC);

COMMIT;

-- =====================================================================
-- 10. projects_v1.sql: Member projects
-- =====================================================================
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

-- =====================================================================
-- 11. forum_v1.sql: Community rooms
-- =====================================================================
-- Community rooms v1: open topic rooms where every member can chat.
-- Needs safety_v1.sql (for reporting). Safe to re-run.
-- The hub keeps working before this runs; the Community page just says
-- it isn't switched on yet.

BEGIN;

-- chapter_id NULL = a network-wide room (all chapters); otherwise that chapter only.
CREATE TABLE IF NOT EXISTS forum_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID REFERENCES chapters(id) ON DELETE CASCADE,
  name VARCHAR(60) NOT NULL,
  description VARCHAR(200),
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_forum_rooms_chapter ON forum_rooms (chapter_id, archived);

CREATE TABLE IF NOT EXISTS forum_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES forum_rooms(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  reply_to_id UUID REFERENCES forum_messages(id) ON DELETE SET NULL,
  deleted_at TIMESTAMP,               -- removed by the sender or a moderator; kept so reports keep context
  deleted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP   -- bumped on delete; lets the chat skip unchanged polls
);
CREATE INDEX IF NOT EXISTS idx_forum_messages_room_time ON forum_messages (room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_forum_messages_room_updated ON forum_messages (room_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_forum_messages_sender_time ON forum_messages (sender_id, created_at DESC);

-- Where each member last read each room (drives the unread counts).
CREATE TABLE IF NOT EXISTS forum_reads (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES forum_rooms(id) ON DELETE CASCADE,
  last_read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, room_id)
);

-- Starter rooms, open to the whole network.
INSERT INTO forum_rooms (name, description)
SELECT v.name, v.description FROM (VALUES
  ('General', 'Anything and everything. Say hi.'),
  ('Introductions', 'Tell us who you are and what you are curious about.'),
  ('Find a co-builder', 'Looking for a technical, design or business teammate? Ask here.'),
  ('Ask for help', 'Stuck on an idea, a module or a decision? Ask the community.')
) AS v(name, description)
WHERE NOT EXISTS (SELECT 1 FROM forum_rooms r WHERE r.chapter_id IS NULL AND r.name = v.name);

COMMIT;

-- =====================================================================
-- 12. problems_v2.sql: Problems to Solve
-- =====================================================================
-- Problems to Solve v2: problems live in the database, members can say they're
-- interested, and projects can point at the problem they're tackling.
-- Needs projects_v1.sql first. Safe to re-run. The hub keeps working before this
-- runs (Problems to Solve shows the original built-in list, read-only).

BEGIN;

-- chapter_id NULL = open to every chapter; otherwise that chapter only.
CREATE TABLE IF NOT EXISTS problems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID REFERENCES chapters(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  sector VARCHAR(30) NOT NULL DEFAULT 'other',
  description TEXT,
  affected VARCHAR(300),
  organisation VARCHAR(120),            -- who raised it (a business, NGO, ...), optional
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  posted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_problems_chapter ON problems (chapter_id, archived);

-- A row = "I'm interested in working on this". Members can remove it any time.
CREATE TABLE IF NOT EXISTS problem_interests (
  problem_id UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (problem_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_problem_interests_user ON problem_interests (user_id);

-- A project can say which problem it is tackling.
ALTER TABLE projects ADD COLUMN IF NOT EXISTS problem_id UUID REFERENCES problems(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_projects_problem ON projects (problem_id);

-- The original seven researched problems, open to everyone.
INSERT INTO problems (title, sector, description, affected, organisation)
SELECT v.title, v.sector, v.description, v.affected, 'Venture Built research'
FROM (VALUES
  ($q$Financial Exclusion Still Locks Out a Quarter of Adults$q$, $q$fintech$q$, $q$26% of Nigerians remain formally financially excluded as of 2023, though inclusion rose from 56% to 64% since 2020 (EFInA Access to Finance Survey, 2023). Exclusion is worst in the Northeast (38%) and Northwest (47%); low or irregular income is now the top barrier, cited by 49% of the excluded, up from 31% in 2020.$q$, $q$Rural and northern Nigerians, informal workers with inconsistent income$q$),
  ($q$MSMEs Can't Get Credit$q$, $q$fintech$q$, $q$Only about 4% of Nigerian MSMEs have access to credit, despite MSMEs making up roughly 84–88% of the national workforce (NBS/PwC MSME surveys, exact figure contested between sources).$q$, $q$Micro and small business owners, the bulk of Nigeria's working population$q$),
  ($q$Post-Harvest Losses Erase Farmer Income$q$, $q$agriculture$q$, $q$Post-harvest losses in Nigeria range from 15% to over 40% depending on crop (NAERLS/UNIZIK study, 2022–2024), with yam losses in Benue State around 40% and overall annual monetary losses estimated at ₦3.5–5 trillion (ActionAid/OTACCWA). SWOFON, a farmer advocacy group, says this wipes out roughly half of smallholder income.$q$, $q$Smallholder farmers, especially maize, cassava, tomato, and yam growers$q$),
  ($q$Rural Healthcare Access Lags Far Behind Urban$q$, $q$healthcare$q$, $q$National doctor-to-patient ratios are disputed (estimates range from 1:2,753 to 1:10,000 depending on source), but rural-specific reporting is clearer: some southern states have one doctor per 30,000 patients, and northern states as bad as 1:45,000 (NMA president, cited in news reports). Patients in some rural areas travel 30+ km to reach care.$q$, $q$Rural communities, especially in the north$q$),
  ($q$Nigeria Has One of the World's Largest Out-of-School Populations$q$, $q$education$q$, $q$UNICEF's 2024 figure puts out-of-school children at 18.3 million nationally (10.2M primary-age, 8.1M secondary-age). One in four Nigerian children is out of school per UNICEF's 2024 MICS-based statement. Three northern states (Kano, Katsina, Jigawa) hold 16% of the primary-age total alone.$q$, $q$Children nationally, disproportionately concentrated in the north$q$),
  ($q$Last-Mile Delivery Runs on an Unverified, Informal Network$q$, $q$logistics$q$, $q$Nigeria ranks 88th of ~139 countries on the World Bank's 2023 Logistics Performance Index (behind South Africa at 19th, Egypt at 57th). A study in Ogun State found parcels routinely moved through informal transport operators without driver or agent verification, straining a system that handles ~120 million e-commerce orders yearly with no verified failed-delivery-rate data available.$q$, $q$E-commerce buyers and sellers, informal transport workers$q$),
  ($q$Grid Power Is Unreliable Even Where It Reaches$q$, $q$energy$q$, $q$National electricity access is 61.2% (World Bank WDI, 2023), leaving Nigeria with the highest number of people without grid access of any country (~85–86 million). The national grid collapsed at least 12 times in 2024 alone, and the World Bank estimates unreliable power costs Nigeria ~2% of GDP.$q$, $q$Households and businesses nationwide, urban and rural alike$q$)
) AS v(title, sector, description, affected)
WHERE NOT EXISTS (SELECT 1 FROM problems p WHERE p.chapter_id IS NULL AND p.title = v.title);

COMMIT;

-- =====================================================================
-- 13. opportunities_v1.sql: Opportunity board
-- =====================================================================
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

-- =====================================================================
-- 14. ventures_to_projects_v1.sql: Old ventures become projects
-- =====================================================================
-- Fold "My Venture" into Projects. Run AFTER projects_v1.sql. Safe to re-run.
--
-- Each existing venture becomes a project owned by its first member, with
-- the same team and roles, flagged as that cohort's program venture.
-- The old ventures / venture_members tables are left untouched as a backup.

BEGIN;

ALTER TABLE projects ADD COLUMN IF NOT EXISTS program_cohort_id UUID REFERENCES cohorts(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS legacy_venture_id UUID UNIQUE;

INSERT INTO projects (owner_id, name, summary, building, stage, program_cohort_id, legacy_venture_id, created_at, updated_at)
SELECT first_member.user_id,
       v.name,
       LEFT(v.tagline, 200),
       v.description,
       CASE v.stage WHEN 'idea' THEN 'idea' WHEN 'validating' THEN 'testing'
                    WHEN 'building' THEN 'prototype' WHEN 'has_users' THEN 'product' ELSE 'exploring' END,
       v.cohort_id,
       v.id,
       v.created_at,
       NOW()
FROM ventures v
JOIN LATERAL (
  SELECT vm.user_id FROM venture_members vm WHERE vm.venture_id = v.id ORDER BY vm.created_at ASC LIMIT 1
) first_member ON true
WHERE NOT EXISTS (SELECT 1 FROM projects p WHERE p.legacy_venture_id = v.id);

INSERT INTO project_members (project_id, user_id, role, added_at)
SELECT p.id, vm.user_id, COALESCE(vm.role, 'Founder'), vm.created_at
FROM projects p
JOIN venture_members vm ON vm.venture_id = p.legacy_venture_id
ON CONFLICT (project_id, user_id) DO NOTHING;

COMMIT;

-- =====================================================================
-- 15. consent_v1.sql: Privacy notice consent
-- =====================================================================
-- Consent v1: remember when each member accepted the Privacy Notice, and which version.
-- Safe to re-run. Until it runs, sign-up still requires the tick box but nothing is recorded.

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_accepted_at TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_version VARCHAR(20);

COMMIT;

-- =====================================================================
-- 16. email_v1.sql: Password reset links
-- =====================================================================
-- Email v1: password-reset links. Safe to re-run.
-- Until this runs (and Resend is connected), "Forgot password?" says it isn't switched on yet.

BEGIN;

-- One row per reset link sent. Only a hash of the link's secret is stored, never the secret itself.
CREATE TABLE IF NOT EXISTS password_resets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_resets_hash ON password_resets (token_hash);
CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets (user_id, created_at DESC);

COMMIT;

-- =====================================================================
-- 17. email_v2.sql: Email verification
-- =====================================================================
-- Email v2: email verification. Safe to re-run. Run after email_v1.sql.
-- Until it runs, nothing about verification shows and sign-up works as before.

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMP;

-- One row per verification link sent. Only a hash of the link's secret is stored.
CREATE TABLE IF NOT EXISTS email_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,              -- the address this link proves; changes to the account's email invalidate it
  token_hash VARCHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_email_verifications_hash ON email_verifications (token_hash);
CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications (user_id, created_at DESC);

COMMIT;

-- =====================================================================
-- 18. cohorts_kind_v1.sql: Cohort vs Club track type
-- =====================================================================
-- Cohorts: kind. Safe to re-run; changes nothing if the column already exists (it does on the live site).
-- The hub tells a real Cohort apart from the self-paced Club Track by this column:
--   'program'    a normal Cohort with a schedule
--   'club_track' the Club's self-paced track
-- It was added to the live database by hand at some point and was missing from the repo, so a
-- fresh database built from these files would fail on Club admissions without it.

BEGIN;
ALTER TABLE cohorts ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'program';
COMMIT;

-- =====================================================================
-- 19. social_v1.sql: Follow-us ticks
-- =====================================================================
-- Social v1: remember when a member said they follow our LinkedIn / Instagram.
-- Self-reported (neither platform lets us check), optional, and a member can
-- undo it. Safe to re-run. Until it runs, the follow step still works in the
-- browser but nothing is saved to the profile.

BEGIN;

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS follows_linkedin_at TIMESTAMP;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS follows_instagram_at TIMESTAMP;

COMMIT;

-- =====================================================================
-- 20. onboarding_v1.sql: Compulsory welcome questions
-- =====================================================================
-- Onboarding v1: the welcome questions are compulsory. This remembers who has
-- finished them, on the account (not just the browser), so refreshing or
-- signing in again can't get around it. Safe to re-run.
--
-- Until it runs, the questions are still required for new sign-ups in that
-- session, but nobody is sent back to them later.
--
-- NOTE: nobody is marked as done here on purpose. Everyone who has not
-- answered the questions (including existing members and admins) will be asked
-- once, the next time they open the hub. If you would rather not ask existing
-- members, run this afterwards:
--   UPDATE profiles SET onboarded_at = NOW() WHERE onboarded_at IS NULL;

BEGIN;

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarded_at TIMESTAMP;

COMMIT;

-- =====================================================================
-- 21. cobuild_v1.sql: Co-builders board
-- =====================================================================
-- Co-builders wanted board v1: remembers WHEN each member joined the board, so other members can be
-- told when someone new joins. Safe to re-run. The hub works without it (the board still shows, ordered
-- by sign-up date, and the "someone joined" notification stays quiet).
--
-- Members already on the board are dated by their sign-up date, so nobody gets a flood of alerts.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS wanted_at TIMESTAMP;

UPDATE profiles p
SET wanted_at = u.created_at
FROM users u
WHERE u.id = p.user_id
  AND p.wanted_at IS NULL
  AND (
    p.open_to_co_build = true
    OR (p.looking_for_role IS NOT NULL AND p.looking_for_role <> '')
    OR p.looking_for_options && ARRAY[
      'Looking for a co-builder', 'Looking to join an existing project', 'Looking for a technical collaborator',
      'Looking for a business or product collaborator', 'Looking for a mentor',
      'Looking for a team member (not a co-founder)', 'Looking for help on a task or short project'
    ]::text[]
  );

-- =====================================================================
-- 22. cobuild_v2.sql: Co-builders board posts
-- =====================================================================
-- Co-builders board v2: a real post instead of vague ticks. Safe to re-run.
-- A member is on the board when they have written what they are building AND who they need.
-- These four extra fields are optional but shown on the card. The hub works without this file (the
-- extra fields are simply not saved or shown until it runs).

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cb_bring VARCHAR(200);   -- what they bring to the team
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cb_hours VARCHAR(30);    -- time they can give
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cb_terms VARCHAR(30);    -- equity | paid | unpaid | open to discuss
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cb_mode  VARCHAR(20);    -- remote | in person | either

-- Anyone listed under the old, vague rules is taken off the board until they write their post.
-- (They get a notification asking them to.) When they finish, they join the board again as new.
UPDATE profiles
SET wanted_at = NULL
WHERE wanted_at IS NOT NULL
  AND (COALESCE(what_building, '') = '' OR COALESCE(looking_for_role, '') = '');

-- =====================================================================
-- 23. openwork_v1.sql: Open to work board
-- =====================================================================
-- "Open to work & volunteering" board v1: members can say they are open to work, volunteering, freelance
-- gigs or internships, plus a short note on what they can do. offering_at remembers WHEN they joined the
-- board so others can be told. Safe to re-run. The hub works without it (the profile section just isn't saved).

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS offering_options TEXT[];
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS offering_note TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS offering_at TIMESTAMP;

-- =====================================================================
-- 24. engage_v1.sql: Weekly check-ins, cheers, engagement emails
-- =====================================================================
-- Engagement v1: the weekly check-in on the dashboard, cheers, and a log of emails we send
-- (weekly digest, nudges) so nobody gets the same one twice. Safe to re-run.
-- Until it runs, the "This week" card stays hidden and the digest and nudge buttons say so.

CREATE TABLE IF NOT EXISTS weekly_checkins (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_key VARCHAR(10) NOT NULL,                 -- e.g. 2026-W46
  body VARCHAR(200) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, week_key)
);
CREATE INDEX IF NOT EXISTS idx_weekly_checkins_week ON weekly_checkins (week_key, created_at);

CREATE TABLE IF NOT EXISTS weekly_cheers (
  week_key VARCHAR(10) NOT NULL,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cheerer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (week_key, author_id, cheerer_id)
);

CREATE TABLE IF NOT EXISTS engagement_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(20) NOT NULL,                     -- digest | nudge
  week_key VARCHAR(10) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, kind, week_key)
);
CREATE INDEX IF NOT EXISTS idx_engagement_emails_user ON engagement_emails (user_id, kind, created_at);

-- =====================================================================
-- 25. cohort_roster_v1.sql: Cohort email list auto-join
-- =====================================================================
-- Cohort email list v1. Safe to re-run.
-- Paste a cohort's emails in the admin (Cohorts page). Anyone who signs up on the hub with one of those
-- emails is made a member of that cohort automatically, and anyone already on the hub is moved in straight away.
-- Until this runs, the email list card says so and sign-up works exactly as before.

CREATE TABLE IF NOT EXISTS cohort_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  email VARCHAR(254) NOT NULL,                       -- always lower case
  added_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  claimed_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  claimed_at TIMESTAMP,
  UNIQUE (cohort_id, email)
);
CREATE INDEX IF NOT EXISTS idx_cohort_invites_email ON cohort_invites (email) WHERE claimed_at IS NULL;

-- =====================================================================
-- 26. feedback_v1.sql: Member feedback box
-- =====================================================================
-- Feedback v1: members drop complaints, bugs and ideas from inside the hub; admins read them and mark them done.
-- Safe to re-run. Until it runs, the Feedback button tells members it is not switched on yet.

CREATE TABLE IF NOT EXISTS hub_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID REFERENCES chapters(id) ON DELETE SET NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,   -- empty when they chose to send it anonymously
  kind VARCHAR(12) NOT NULL,                              -- broken | idea | complaint | other
  body VARCHAR(1500) NOT NULL,
  page VARCHAR(60),                                       -- which page they were on, e.g. opportunities
  status VARCHAR(10) NOT NULL DEFAULT 'new',              -- new | seen | done
  admin_note TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_hub_feedback_chapter ON hub_feedback (chapter_id, status, created_at DESC);

-- =====================================================================
-- 27. settings_v1.sql: Hub on/off settings
-- =====================================================================
-- Hub settings v1: small on/off switches an admin can flip. Safe to re-run.
-- First use: "Leaderboard ranking". Until this runs the leaderboard shows everyone with no ranking.

CREATE TABLE IF NOT EXISTS hub_settings (
  key VARCHAR(60) PRIMARY KEY,
  value JSONB,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL
);

-- =====================================================================
-- 28. cohort_onboarding_v1.sql: Cohort onboarding checklist
-- =====================================================================
-- Cohort onboarding checklist v1. Safe to re-run.
-- A cohort can require every member to finish the four-part checklist (profile, product, commitments,
-- expectation sheet) before they can use the rest of the hub. Turn it on per cohort in the admin (Cohorts page).
-- Until this runs, nothing is locked and the checklist does not show.

ALTER TABLE cohorts ADD COLUMN IF NOT EXISTS onboarding_required BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone VARCHAR(40);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS school VARCHAR(120);

CREATE TABLE IF NOT EXISTS cohort_onboarding (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  product JSONB NOT NULL DEFAULT '{}'::jsonb,        -- Part 2: the product
  commitments JSONB NOT NULL DEFAULT '{}'::jsonb,    -- Part 3: ticked commitments
  expectations JSONB NOT NULL DEFAULT '{}'::jsonb,   -- Part 4: the expectation sheet answers
  completed_at TIMESTAMP,
  waived_at TIMESTAMP,                               -- an admin let them in without finishing
  waived_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, cohort_id)
);

-- =====================================================================
-- 29. cohort_groups_v1.sql: Volunteer groups
-- =====================================================================
-- Volunteer groups v1. Safe to re-run.
-- Lets an admin put each cohort member into a volunteer group (Design & Content, Events & Logistics, ...).
-- Until it runs, members' volunteer answers still save and show; assigning groups says it is not switched on.

ALTER TABLE cohort_onboarding ADD COLUMN IF NOT EXISTS volunteer_group VARCHAR(60);

-- =====================================================================
-- 30. announce_v2.sql: Announcement questions (T-shirt) and emailing
-- =====================================================================
-- Announcements v2: an announcement can ask a multiple-choice question (for example a T-shirt size),
-- and every announcement can be emailed to members. Safe to run again.
-- Until it runs, announcements work as before: no question, no email.

ALTER TABLE announcements ADD COLUMN IF NOT EXISTS question VARCHAR(200);
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS options JSONB;            -- e.g. ["S","M","L","XL"]
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS email_requested BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS announcement_answers (
  announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice VARCHAR(60) NOT NULL,
  answered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (announcement_id, user_id)
);

-- Who has already been emailed which announcement, so nobody gets it twice.
CREATE TABLE IF NOT EXISTS announcement_emails (
  announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (announcement_id, user_id)
);

-- =====================================================================
-- 31. employers_v1.sql: Employers and job posts
-- =====================================================================
-- Employers and job posts v1: companies and people in the workspace can post paid jobs, internships,
-- volunteer roles and freelance gigs for student builders. Every post waits for the team to approve it
-- (unless the team has marked that employer as trusted). Safe to run again.
-- Until it runs, nobody can sign up as an employer and the Opportunities board works as before.

ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS pay_type VARCHAR(12);          -- paid | stipend | unpaid
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS pay_detail VARCHAR(120);       -- e.g. "NGN 50,000 a month"
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS hours VARCHAR(60);             -- e.g. "10 hours a week"
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS work_mode VARCHAR(10);         -- remote | onsite | hybrid
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS adults_only BOOLEAN DEFAULT FALSE;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS apply_email VARCHAR(200);
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS reject_note TEXT;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS decided_at TIMESTAMP;
-- status is now: pending (waiting for the team) | published | declined | archived

CREATE TABLE IF NOT EXISTS employer_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  company VARCHAR(160) NOT NULL,
  website TEXT,
  about TEXT,
  trusted BOOLEAN NOT NULL DEFAULT FALSE,     -- the team has checked them: their posts go live straight away
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_opportunities_posted_by ON opportunities (posted_by, created_at);

-- =====================================================================
-- 32. tools_v1.sql: Build tools page
-- =====================================================================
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

-- =====================================================================
-- 33. announce_v3.sql: Automatic update announcements
-- =====================================================================
-- Announcements v3: automatic "what's new" updates (new session, assignment, job, opportunity, tool) that show in
-- Announcements and are emailed. An update can be for one cohort only, can link to the right page, and is posted
-- once only (ref). Safe to run again. Needs announce_v2.sql first.

ALTER TABLE announcements ADD COLUMN IF NOT EXISTS kind VARCHAR(20);                 -- announcement | session | assignment | job | opportunity | tool
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS link VARCHAR(300);                -- where the button goes, e.g. /events
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS cohort_id UUID REFERENCES cohorts(id) ON DELETE CASCADE;   -- only this cohort sees and gets it
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS ref VARCHAR(80);                  -- e.g. session:<id>, so the same thing is never announced twice
CREATE UNIQUE INDEX IF NOT EXISTS idx_announcements_ref ON announcements (ref) WHERE ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_announcement_emails_sent ON announcement_emails (sent_at);

-- =====================================================================
-- 34. club_class_v1.sql: Club class lessons, questions, marking
-- =====================================================================
-- Club class v1: video lessons with questions and a summary, due dates, and automatic marking. A lesson is an
-- assignment with extra fields, so progress, the review queue and feedback all keep working. Safe to run again.
-- Until it runs, assignments work exactly as before.

ALTER TABLE assignments ADD COLUMN IF NOT EXISTS kind VARCHAR(10) NOT NULL DEFAULT 'task';      -- task | lesson
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS video_url TEXT;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS watch_minutes INT;                              -- length of the video; they cannot hand in before most of it has passed
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS questions JSONB;                                -- [{id,type:'choice'|'written',text,options?,correct?,minWords?}]
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS min_words INT DEFAULT 60;                       -- the summary
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS pass_mark INT DEFAULT 60;                       -- percent of the multiple-choice questions
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS auto_mark BOOLEAN NOT NULL DEFAULT TRUE;        -- false = an admin approves each one
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS opens_at TIMESTAMP;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS due_at TIMESTAMP;

ALTER TABLE submissions ADD COLUMN IF NOT EXISTS answers JSONB;                                  -- {answers:{q1:2,q2:'...'}, summary:'...'}
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS score INT;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS is_late BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS auto_marked BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS attempts INT NOT NULL DEFAULT 0;

-- When a student first opened a lesson (so "finish the video first" can be checked).
CREATE TABLE IF NOT EXISTS lesson_opens (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  first_opened_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, assignment_id)
);
CREATE INDEX IF NOT EXISTS idx_assignments_due ON assignments (due_at);

-- =====================================================================
-- 35. withdrawn_v1.sql: Withdrawn membership status
-- =====================================================================
-- Who withdrew, when and why. Safe to re-run.
-- When someone leaves the Club or a Cohort (they leave themselves, or an admin moves them), their old
-- membership is kept as history marked 'withdrawn'. These columns record WHEN, BY WHOM and an optional note.
--   withdrawn_by = the person themselves  -> they left on their own
--   withdrawn_by = an admin               -> an admin moved them
--   withdrawn_by empty                    -> it happened before we started recording
-- Until this runs, withdrawals still work; the admin list just can't say who did it.

ALTER TABLE memberships ADD COLUMN IF NOT EXISTS withdrawn_at TIMESTAMP;
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS withdrawn_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS withdrawn_note VARCHAR(300);

-- Earlier withdrawals: use the decision date as the best guess for when.
UPDATE memberships SET withdrawn_at = COALESCE(decided_at, created_at) WHERE status = 'withdrawn' AND withdrawn_at IS NULL;

-- =====================================================================
-- 36. growth_v1.sql: Growth tracking
-- =====================================================================
-- Phone alerts (web push) and friend invites v1. Safe to re-run.
-- push_subscriptions: one row per phone/browser that turned alerts on.
-- users.referred_by: who invited this member (from their personal invite link).
-- Until it runs, the hub works as before: the "Turn on phone alerts" button says it is not ready, and invites are not counted.

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent VARCHAR(200),
  failures INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_sent_at TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions (user_id);

ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users (referred_by);

-- =====================================================================
-- 37. announce_v4.sql: Announcement pop-ups
-- =====================================================================
-- Announcements v4: a question can pop up in front of members when they open the hub (like the checklist),
-- and can be marked "must answer". Safe to run again. Needs announce_v2.sql first.

ALTER TABLE announcements ADD COLUMN IF NOT EXISTS popup BOOLEAN NOT NULL DEFAULT FALSE;           -- show the question as a pop-up until it is answered
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS popup_required BOOLEAN NOT NULL DEFAULT FALSE;  -- the pop-up cannot be skipped

-- =====================================================================
-- 38. cofounders_v1.sql: Co-founder board
-- =====================================================================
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

-- =====================================================================
-- 39. cofounder_team_v1.sql: Invite your co-founder, My team
-- =====================================================================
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

-- =====================================================================
-- 40. cofounder_team_v2.sql: Equity question
-- =====================================================================
-- Co-founder onboarding: the equity step is now a question with three answers instead of a tick box. Safe to run again.
ALTER TABLE cofounder_onboarding ADD COLUMN IF NOT EXISTS equity_talked VARCHAR(12);   -- agreed | discussed | not_yet

-- =====================================================================
-- 41. club_path_v1.sql: Club learning path stages
-- =====================================================================
-- Club learning path: a lesson can be tagged with a stage (ideation, problem, solution, validation, market, pitching).
-- Finishing the lessons of a stage earns that stage's badge on the member's dashboard. Safe to run again.
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS path_stage VARCHAR(16);

-- =====================================================================
-- 42. resource_progress_v1.sql: Watched/read marks
-- =====================================================================
-- Library progress: a member marks a video as watched or a reading as read. Safe to run again.
CREATE TABLE IF NOT EXISTS resource_progress (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource_id UUID NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, resource_id)
);

-- =====================================================================
-- 43. partners_v1.sql: Investor and mentor access, listings, intro requests
-- =====================================================================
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

-- =====================================================================
-- 44. prep_v1.sql: Weekly prep material
-- =====================================================================
-- Prep resources v1: pick resources from the hub's library to be a week's prep material. Safe to re-run.
-- Members see them under "Prep material" on that week of the Curriculum. Until it runs, the page shows the written
-- prep note as before and the admin "Prep resources" box says it needs this file.

CREATE TABLE IF NOT EXISTS week_resources (
  week_id UUID NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
  resource_id UUID NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  added_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (week_id, resource_id)
);
CREATE INDEX IF NOT EXISTS idx_week_resources_week ON week_resources (week_id, position);

-- #####################  PART 2: STARTING CONTENT  #####################
-- Each block skips anything already there, so it will not double up.

-- =====================================================================
-- 45. learn_module01_v1.sql: Learn: module 1 extra videos
-- =====================================================================
-- Module 01 "Finding a Real Problem": 4 more videos + 2 essays.
-- Videos checked against YouTube oEmbed (title + channel) on 2026-10-31.
-- Safe to re-run: skips anything whose YouTube ID / URL is already in the library.

BEGIN;

WITH src AS (
  SELECT chapter_id, created_by FROM resources
  WHERE learn_module_id IS NOT NULL ORDER BY created_at ASC LIMIT 1
)
INSERT INTO resources (title, description, resource_type, file_url, visibility, chapter_id, created_by, learn_module_id, created_at)
SELECT v.title, v.description, v.resource_type, v.file_url, 'all',
       src.chapter_id, src.created_by, m.id, now() + v.ord * interval '1 second'
FROM (VALUES
  (1, 'recording', 'https://www.youtube.com/watch?v=Th8JoIan4dg', 'Th8JoIan4dg',
   'How to Get and Evaluate Startup Ideas',
   'Jared Friedman (YC) on the most common mistakes with startup ideas, where good ones come from, and how to judge yours.'),
  (2, 'recording', 'https://www.youtube.com/watch?v=Jcuqq48CNj8', 'Jcuqq48CNj8',
   'Where Do Great Startup Ideas Come From?',
   'Dalton Caldwell and Michael Seibel (YC) on how the best founders actually stumbled onto their ideas.'),
  (3, 'recording', 'https://www.youtube.com/watch?v=GU9iT7MW0rs', 'GU9iT7MW0rs',
   'Tarpit Ideas: The Sequel',
   'YC on "tarpit" ideas: ideas that sound great and that lots of founders try, but that keep failing for reasons that are hard to see up front.'),
  (4, 'recording', 'https://www.youtube.com/watch?v=FlCWg-KkUN4', 'FlCWg-KkUN4',
   'Paul Graham on How to Get Startup Ideas',
   'A 4-minute clip: the way to get startup ideas is not to try to think of them, but to notice problems in your own life.'),
  (5, 'article', 'https://paulgraham.com/schlep.html', 'paulgraham.com/schlep.html',
   'Schlep Blindness',
   'Paul Graham on why the best problems are often the tedious, unglamorous ones everyone avoids, and why that is your opening.'),
  (6, 'article', 'https://paulgraham.com/organic.html', 'paulgraham.com/organic.html',
   'Organic Startup Ideas',
   'Paul Graham on why the strongest ideas grow out of something you yourself need, rather than something you sat down to invent.')
) AS v(ord, resource_type, file_url, match_key, title, description)
JOIN learn_modules m
  ON regexp_replace(lower(m.title), '\s+', '', 'g') = 'findingarealproblem'
CROSS JOIN src
WHERE NOT EXISTS (SELECT 1 FROM resources r WHERE r.file_url LIKE '%' || v.match_key || '%');

COMMIT;

-- =====================================================================
-- 46. learn_videos_v1.sql: Learn: videos batch 1
-- =====================================================================
-- Learn videos v1: 8 videos for the new / thin modules.
--
-- Run AFTER learn_curriculum_v2.sql. Safe to re-run (skips any video
-- already linked to the same module).
--
-- Every YouTube ID below was matched to its exact title by at least two
-- independent sources (video-summary indexes such as Summify, Glasp,
-- VideoHighlight, Chaindesk). IDs with only one source were left out.

BEGIN;

WITH src AS (
  SELECT chapter_id, created_by FROM resources
  WHERE learn_module_id IS NOT NULL ORDER BY created_at ASC LIMIT 1
)
INSERT INTO resources (title, description, resource_type, file_url, visibility, chapter_id, created_by, learn_module_id)
SELECT v.title, v.description, 'recording', v.file_url, 'all', src.chapter_id, src.created_by, m.id
FROM (VALUES
  ('Problem Validation', 'How to Talk to Users (Eric Migicovsky)',
   'Pebble founder Eric Migicovsky on user interviews: ask about what people actually did, never pitch, and listen more than you talk. Built on The Mom Test.',
   'https://www.youtube.com/watch?v=MT4Ig2uqjTc'),

  ('Market Size & Why Now', 'How to Evaluate Startup Ideas',
   'Kevin Hale (YC) on treating your idea as a hypothesis about fast growth, and what makes a problem popular, growing, urgent, expensive or frequent.',
   'https://www.youtube.com/watch?v=DOtCl5PU8F0'),

  ('Competitive Analysis & Positioning', 'Competition is for Losers',
   'Peter Thiel''s Stanford lecture on why great startups aim to own a small market outright instead of fighting head-on in a crowded one.',
   'https://www.youtube.com/watch?v=3Fx5Q8xGU8k'),

  ('Product-Market Fit', 'How to Find Product Market Fit',
   'Weebly founder David Rusenko on the long road to product-market fit, and the signals that tell you when you have it.',
   'https://www.youtube.com/watch?v=0LNQxT9LvM0'),

  ('Business Model & Unit Economics', 'Startup Business Models and Pricing',
   'Aaron Epstein (YC) on the handful of business models behind nearly every billion-dollar company, and how to price your product.',
   'https://www.youtube.com/watch?v=oWZbWzAyHAE'),

  ('Basic Growth & Metrics', 'The Original Growth Hacker Reveals His Secrets',
   'Sean Ellis, who coined "growth hacking" and created the 40% product-market fit survey, on how to grow once something is working (Lenny''s Podcast).',
   'https://www.youtube.com/watch?v=VjJ6xcv7e8s'),

  ('Co-founder Dynamics', 'How to Find a Cofounder',
   'Kat Mañalac (YC) on where strong co-founders usually come from and what to check before you commit to one.',
   'https://www.youtube.com/watch?v=CRLzkbtKPGM'),

  ('Fundraising in Africa', 'How Startup Fundraising Works',
   'Brad Flora (YC) breaks down seven myths about raising a first round, and why investor rejection is a normal part of the process.',
   'https://www.youtube.com/watch?v=zBUhQPPS9AY')
) AS v(module_title, title, description, file_url)
JOIN learn_modules m
  ON regexp_replace(lower(m.title), '\s+', '', 'g') = regexp_replace(lower(v.module_title), '\s+', '', 'g')
CROSS JOIN src
WHERE NOT EXISTS (
  SELECT 1 FROM resources r WHERE r.file_url = v.file_url AND r.learn_module_id = m.id
);

COMMIT;

-- Check afterwards (expect 8 rows):
-- SELECT m.module_number, m.title, r.title AS video
-- FROM resources r JOIN learn_modules m ON m.id = r.learn_module_id
-- WHERE r.file_url LIKE 'https://www.youtube.com/watch?v=%' AND r.created_at > now() - interval '1 hour'
-- ORDER BY m.module_number;

-- =====================================================================
-- 47. learn_videos_v2.sql: Learn: videos batch 2
-- =====================================================================
-- Learn videos v2: 22 more videos across 11 modules.
--
-- Every ID was checked directly against YouTube (oEmbed: title + channel)
-- on 2026-10-31. Safe to re-run: a video is skipped if its YouTube ID is
-- already anywhere in the resources table (any module, any URL format).
-- Videos keep the order below within each module.

BEGIN;

WITH src AS (
  SELECT chapter_id, created_by FROM resources
  WHERE learn_module_id IS NOT NULL ORDER BY created_at ASC LIMIT 1
)
INSERT INTO resources (title, description, resource_type, file_url, visibility, chapter_id, created_by, learn_module_id, created_at)
SELECT v.title, v.description, 'recording', 'https://www.youtube.com/watch?v=' || v.yt_id, 'all',
       src.chapter_id, src.created_by, m.id, now() + v.ord * interval '1 second'
FROM (VALUES
  -- 02 Problem Validation
  ( 1, 'Problem Validation', 'vDXkpJw16os', 'How to Get and Test Startup Ideas',
   'Michael Seibel (YC) on where good ideas come from and how to test them quickly before you commit. 6 minutes.'),
  ( 2, 'Problem Validation', 'Stc0beAxavY', 'The Jobs to Be Done Theory',
   'Clay Christensen''s famous milkshake story: customers "hire" products to do a job. Find the job and you find the real problem.'),
  ( 3, 'Problem Validation', 'FG1Fa-t4AEQ', 'How to Talk to Customers with Rob Fitzpatrick',
   'The author of The Mom Test, in a long-form session on customer conversations and early-stage startup advice. About an hour; worth it.'),

  -- 03 Market Size & Why Now
  ( 4, 'Market Size & Why Now', 'M_RMTC2YmXY', 'How to Calculate Total Addressable Market (TAM)',
   'Slidebean walks through TAM, SAM and SOM, and why investors trust a bottom-up number over a top-down guess.'),

  -- 04 Competitive Analysis & Positioning
  ( 5, 'Competitive Analysis & Positioning', 'tzsmJtKZ2No', 'How To Compete With Amazon and Google',
   'YC partners on why founders overestimate competitors, and how a small startup beats a giant with structural advantages.'),
  ( 6, 'Competitive Analysis & Positioning', 'tlfSkPdQDSU', 'How to Nail Product Positioning',
   'April Dunford, author of Obviously Awesome, on positioning against the alternatives your customers actually consider.'),

  -- 05 Solution Validation
  ( 7, 'Solution Validation', '3sUozPcH4fY', 'Build the Right It',
   'Alberto Savoia (Google''s first engineering director) at Stanford on pretotyping: test whether people want it before you build it.'),
  ( 8, 'Solution Validation', 'LfbLRT4QtWs', 'An Introduction to Pretotyping: The Palm Pilot Examples',
   'Savoia on the Palm Pilot story, where the founder carried a block of wood in his pocket to test the idea before building anything.'),
  ( 9, 'Solution Validation', 'O_xjb7LB7VY', 'Prototyping Everything',
   'Rob Fitzpatrick, author of The Mom Test, on testing ideas cheaply and early instead of betting months on a build.'),

  -- 06 Building a First Prototype / MVP
  (10, 'Building a First Prototype / MVP', '1hHMwLxN6EM', 'How to Plan an MVP',
   'Michael Seibel (YC) on scoping a ridiculously simple first version so you can get it in front of users fast.'),
  (11, 'Building a First Prototype / MVP', '3xU050kMbHM', 'How to Launch (Again and Again)',
   'Kat Mañalac (YC) on why launching is not one big moment but something you keep doing.'),
  (12, 'Building a First Prototype / MVP', 'u36A-YTxiOw', 'The Best Way To Launch Your Startup',
   'YC Startup School on getting your first version out the door and in front of real users.'),

  -- 07 Getting Your First Customers
  (13, 'Getting Your First Customers', 'hyYCn_kAngI', 'How to Get Your First Customers',
   'Gustaf Alströmer (YC) on finding your first customers by hand: who to talk to, how to reach them, and asking for payment early.'),
  (14, 'Getting Your First Customers', '_FBivfgOvuE', 'How to Get Your First 10 Customers',
   'YC on the unscalable, one-by-one work of landing your first ten customers.'),
  (15, 'Getting Your First Customers', 'NZp5j5hvn9I', '50 Founders Share How They Got Their First Customers',
   'Four minutes of real founders saying exactly how they found their first customers. Proof that it''s usually manual.'),

  -- 11 Co-founder Dynamics
  (16, 'Co-founder Dynamics', '9NhEBVPlJs4', 'How Much Equity to Give Your Cofounder',
   'Michael Seibel (YC) on splitting equity with your co-founder, and why being generous avoids a lot of pain later.'),

  -- 12 Hiring & Team Building
  (17, 'Hiring & Team Building', 'CUZ6PKJZvXE', 'Don''t Make These Hiring Mistakes',
   'YC on the most common hiring mistakes early founders make, and how to avoid them.'),
  (18, 'Hiring & Team Building', 'B2QdN0-fAbw', 'How Much Equity Should I Give My First Employees?',
   'YC partner Tim Brady on how to think about equity for your first hires. 5 minutes.'),

  -- 13 Startup Legal Basics (Nigeria)
  (19, 'Startup Legal Basics (Nigeria)', 'W7V5gv5WiVY', 'How the Nigerian Startup Act Can Help Your Startup Scale',
   'Lawyer and author Omoruyi Edoigiawerie on Techpoint Africa, on what the Nigerian Startup Act 2022 means for founders.'),
  (20, 'Startup Legal Basics (Nigeria)', '7fDzNwZgawQ', 'Company Registration on the New CAC Portal',
   'A step-by-step walkthrough of registering a company on the Corporate Affairs Commission''s online portal (ICRP).'),

  -- 15 Fundraising in Africa
  (21, 'Fundraising in Africa', 'Q24pc1-4diQ', 'How Y Combinator & Microtraction Invest in African Startups',
   'The Flip on how YC and Lagos-based pre-seed investor Microtraction think about backing early African startups.'),

  -- 16 Common Founder Mistakes
  (22, 'Common Founder Mistakes', 'D56QeyyQMLI', 'The Biggest Mistakes First-Time Founders Make',
   'Michael Seibel (YC) on the mistakes he sees first-time founders make over and over. 7 minutes.')
) AS v(ord, module_title, yt_id, title, description)
JOIN learn_modules m
  ON regexp_replace(lower(m.title), '\s+', '', 'g') = regexp_replace(lower(v.module_title), '\s+', '', 'g')
CROSS JOIN src
WHERE NOT EXISTS (
  SELECT 1 FROM resources r WHERE r.file_url LIKE '%' || v.yt_id || '%'
);

COMMIT;

-- Check afterwards: videos per module
-- SELECT m.module_number, m.title,
--        COUNT(r.id) FILTER (WHERE r.file_url ~ '(youtube\.com|youtu\.be)') AS videos,
--        COUNT(r.id) AS total
-- FROM learn_modules m LEFT JOIN resources r ON r.learn_module_id = m.id
-- GROUP BY m.id ORDER BY m.module_number;

-- =====================================================================
-- 48. learn_videos_v3.sql: Learn: videos batch 3
-- =====================================================================
-- Learn videos v3: 35 more videos, chosen to fill the gaps against the 12-week Cohort plan.
--
-- Every ID was checked directly against YouTube (oEmbed: title + channel, and that it can be embedded in the hub)
-- on 2026-11-23. Safe to re-run: a video is skipped if its YouTube ID is already anywhere in the resources table
-- (any module, any URL format). Videos keep the order below within each module.
--
-- Where the new ones help (week of the Cohort plan -> what was thin before):
--   Wk 01 Fundamentals, ideas, co-builders      -> How to Start a Startup, co-founder mistakes and conflict
--   Wk 02 Problem breakdown and validation      -> How to talk to users, running a user interview
--   Wk 03/04 Solution validation, first version -> Building product with Michael Seibel
--   Wk 05 Market sizing and competition         -> bottom-up market sizing
--   Wk 06 How investors read a market           -> how VCs make decisions, metrics investors want
--   Wk 08 Business model and distribution       -> nine business models, pricing, sales playbook, growth
--   Wk 09 Unit economics and financial modelling-> unit economics, metrics, startup finances, financial model
--   Wk 10 Fundraising 101                       -> SAFEs and priced rounds, cold emailing investors, dilution
--   Wk 11 How raising goes, plus legal basics   -> how raising really goes, term sheets, legal and equity basics
--   Wk 12 Storytelling and pitch prep           -> how to pitch, seed pitch, Demo Day, live deck teardown, storytelling
-- After running this, open Admin -> Weekly plan and sessions -> Suggest for every week to attach them as prep.

BEGIN;

WITH src AS (
  SELECT chapter_id, created_by FROM resources
  WHERE learn_module_id IS NOT NULL ORDER BY created_at ASC LIMIT 1
)
INSERT INTO resources (title, description, resource_type, file_url, visibility, chapter_id, created_by, learn_module_id, created_at)
SELECT v.title, v.description, 'recording', 'https://www.youtube.com/watch?v=' || v.yt_id, 'all',
       src.chapter_id, src.created_by, m.id, now() + v.ord * interval '1 second'
FROM (VALUES
  -- Finding a Real Problem
  (1, 'Finding a Real Problem', 'CBYhVcO4WgI', 'How to Start a Startup: Lecture 1',
   'Sam Altman and Dustin Moskovitz open YC''s "How to Start a Startup" course: why to start a company, what founders actually do, and what it takes. Stanford CS183F lecture 1, about 44 minutes. Good first watch for the programme.'),
  (2, 'Finding a Real Problem', '0lJKucu6HJc', 'How to Succeed with a Startup',
   'Sam Altman (then president of YC) on what separates the startups that work from the ones that stall. 16 minutes.'),
  -- Co-founder Dynamics
  (3, 'Co-founder Dynamics', 'dlfjs_eEEzs', 'Co-founder Mistakes That Kill Companies',
   'YC on the co-founder mistakes that quietly kill companies, and how to avoid them before they start. 9 minutes.'),
  (4, 'Co-founder Dynamics', 'bvjyaz4ZiVI', 'How Top Founders Handle Co-founder Conflict',
   'How strong founding teams handle disagreement between co-founders without breaking the company. From Y Combinator, about 43 minutes.'),
  -- Problem Validation
  (5, 'Problem Validation', 'z1iF1c8w5Lg', 'How to Talk to Users',
   'Startup School''s practical guide to talking to users: who to talk to, what to ask, and how to learn the truth about your problem. 18 minutes.'),
  (6, 'Problem Validation', 'qAws7eXItMk', 'How to Run a User Interview with Emmett Shear',
   'Emmett Shear (Twitch co-founder) on how to run a good user interview and what to listen for. From YC''s How to Start a Startup course, about 46 minutes.'),
  -- Building a First Prototype / MVP
  (7, 'Building a First Prototype / MVP', 'C27RVio2rOs', 'Building Product with Michael Seibel',
   'Michael Seibel (YC) on how to build a product early: ship fast, stay close to users and keep improving. A long session of about an hour.'),
  -- Market Size & Why Now
  (8, 'Market Size & Why Now', 'nCYOMU7rKCs', 'The Right Way to Calculate Your Market Size',
   'A clear walk through TAM, SAM and SOM and how to size your market from the bottom up, the way investors trust. Slidebean, 10 minutes.'),
  (9, 'Market Size & Why Now', 'I6iQU4355Ng', 'How Venture Capitalists Make Decisions',
   'A short Stanford GSB study of how venture capitalists decide what to back, which is how an investor reads a market and your chance of a big outcome. 6 minutes.'),
  -- Business Model & Unit Economics
  (10, 'Business Model & Unit Economics', 'yZmjefvXefg', 'Metrics Investors Want and the Nine Business Models',
   'YC partner Anu Hariharan on the metrics investors look for in a business model, and the nine business models most startups fit. About 34 minutes (hosted by SInC IIT Delhi).'),
  (11, 'Business Model & Unit Economics', '4hjiRmgmHiU', 'How to Price for B2B',
   'Startup School on pricing for business customers: what to charge, how to test it and the common mistakes. 18 minutes.'),
  (12, 'Business Model & Unit Economics', 'jwXlo9gy_k4', 'Startup Pricing 101',
   'Kevin Hale (YC) on pricing: the "pricing thermometer" of cost, price and value, and why most startups charge too little. 20 minutes.'),
  (13, 'Business Model & Unit Economics', 'LBC16jhiwak', 'Managing Startup Finances',
   'Kirsty Nathoo, YC''s CFO, on managing startup money: burn, runway and what to check every week. 29 minutes. Core viewing for financial modelling.'),
  (14, 'Business Model & Unit Economics', 'Ye7VeofnBfc', 'Financial Modeling for Startups, Explained',
   'Slidebean on how to build your first startup financial model: the drivers, revenue, costs and cash. 15 minutes.'),
  (15, 'Business Model & Unit Economics', 'AMKgcBzK7cg', 'Unit Economics for Startups',
   'Eric Andrews on unit economics across e-commerce, software and hardware: what to measure per customer and why it decides whether you can scale. 18 minutes.'),
  -- Basic Growth & Metrics
  (16, 'Basic Growth & Metrics', 'fdD4y4Civp4', 'Consumer Startup Metrics',
   'Tom Blomfield (YC; founder of Monzo) on the numbers consumer startups track: growth, retention, unit economics and NPS. 22 minutes.'),
  (17, 'Basic Growth & Metrics', '_mKeVGSqQac', 'B2B Startup Metrics',
   'The same idea for business-to-business startups: the metrics that show whether it is working. Startup School, 24 minutes.'),
  (18, 'Basic Growth & Metrics', 'DH7REvnQ1y4', 'The Sales Playbook for Founders',
   'Startup School on how founders sell before they have a sales team, and how to find and test the channels that bring customers. 19 minutes.'),
  (19, 'Basic Growth & Metrics', '6lY9CYIY4pQ', 'Growth for Startups',
   'Gustaf Alstromer (YC) on growth: how to find the distribution channels that work and keep growing. 39 minutes.'),
  -- Fundraising in Africa
  (20, 'Fundraising in Africa', 'Dk6JNTDec9I', 'Understanding SAFEs and Priced Equity Rounds',
   'Kirsty Nathoo (YC) explains how SAFEs and priced equity rounds work, in plain language, with valuation and dilution examples. 45 minutes.'),
  (21, 'Fundraising in Africa', 'A3MmYbH1hbs', 'How to Cold Email Investors',
   'Michael Seibel (YC) on how to write a cold email to an investor that actually gets a reply. 8 minutes.'),
  (22, 'Fundraising in Africa', 'PtTDmeU-Kok', 'How SAFEs and Convertible Notes Work',
   'Carta explains the two most common early funding instruments in five minutes.'),
  (23, 'Fundraising in Africa', '5vaXt-Awuq4', 'How Dilution Works',
   'Carta on how your ownership shrinks when you raise money, and how to think about it. 3 minutes.'),
  (24, 'Fundraising in Africa', '0JBOSmRo8js', 'How to Raise Money',
   'Marc Andreessen, Ron Conway and Parker Conrad on how raising money really goes: the meetings, the pressure and the mistakes. From YC''s How to Start a Startup, about 50 minutes.'),
  (25, 'Fundraising in Africa', 'wnyI7ZM_Mrk', 'Understanding Investor Terms and Incentives',
   'Dalton Caldwell and Michael Seibel on what investor terms are for, what investors want, and the rookie mistakes. 10 minutes.'),
  (26, 'Fundraising in Africa', 'W01Qm64kvSs', 'A Startup Term Sheet Explained by a Lawyer',
   'A lawyer explains a term sheet, part 1: the offering terms every founder should understand before signing. Carta, 5 minutes.'),
  (27, 'Fundraising in Africa', 'FK7lYf1UZZ8', '5 Biggest Term Sheet Mistakes Founders Make',
   'Dreamit on the five term sheet mistakes founders make most often, and how to avoid them. 18 minutes.'),
  -- Startup Legal Basics (Nigeria)
  (28, 'Startup Legal Basics (Nigeria)', 'wH3TKpALlw4', 'Starting a Company: Key Terms You Should Know',
   'Startup School on the key legal and equity terms to know when you start a company. 18 minutes.'),
  (29, 'Startup Legal Basics (Nigeria)', 'sd9yLmJ1Jfk', 'Legal and Accounting Basics for Startups',
   'Kirsty Nathoo and Carolynn Levy (YC) on the legal and accounting basics every startup needs: incorporation, equity and the paperwork around raising money. About 48 minutes.'),
  (30, 'Startup Legal Basics (Nigeria)', '4WaJD0MF4q4', 'How Startup Equity Really Works',
   'Slidebean on startup equity: who gets what and why, and how shares, vesting and options fit together. 9 minutes.'),
  -- Pitching Basics
  (31, 'Pitching Basics', '17XZGUX_9iM', 'How to Pitch Your Startup',
   'Kevin Hale (YC) on how to pitch your startup: package your idea so an investor understands it quickly. 28 minutes. Core viewing for pitch prep.'),
  (32, 'Pitching Basics', 'lw2X3PxKlAY', 'How to Pitch Your Seed-Stage Startup',
   'Michael Seibel (YC) on how to pitch a seed-stage startup: what to say and in what order. About 29 minutes (SaaStr).'),
  (33, 'Pitching Basics', 'IO11PLB2UV8', 'Demo Day: How to Deliver a Startup Pitch Deck',
   'Slidebean on how to deliver a startup pitch deck on stage at Demo Day. 8 minutes.'),
  (34, 'Pitching Basics', '30Fll6KuDuQ', 'Live Pitch Deck Teardown with VCs',
   'A live teardown: VCs give real-time feedback on startup pitch decks from the audience. TechCrunch Disrupt 2024, about 37 minutes. Watch it before the deck teardown session.'),
  (35, 'Pitching Basics', 'e9w8B0H0Fls', 'How to Tell the Story of Your Business',
   'Donald Miller (StoryBrand) on how to tell the story of your business so that people understand it and care. 28 minutes.')
) AS v(ord, module_title, yt_id, title, description)
JOIN learn_modules m
  ON regexp_replace(lower(m.title), '\s+', '', 'g') = regexp_replace(lower(v.module_title), '\s+', '', 'g')
CROSS JOIN src
WHERE NOT EXISTS (
  SELECT 1 FROM resources r WHERE r.file_url LIKE '%' || v.yt_id || '%'
);

COMMIT;

-- Check afterwards: videos per module
-- SELECT m.module_number, m.title,
--        COUNT(r.id) FILTER (WHERE r.file_url ~ '(youtube\.com|youtu\.be)') AS videos,
--        COUNT(r.id) AS total
-- FROM learn_modules m LEFT JOIN resources r ON r.learn_module_id = m.id
-- GROUP BY m.id ORDER BY m.module_number;

-- =====================================================================
-- 49. learn_videos_v4.sql: Learn: videos batch 4 (startup world)
-- =====================================================================
-- Learn videos v4: 23 videos on how the startup world works, for Week 1 of the Cohort plan and for the Community path.
--
-- What is a startup, what founders do, how to find and choose a co-founder, what venture capitalists, angel investors and
-- accelerators are, the funding stages, bootstrapping versus raising, and the African and Nigerian startup ecosystem.
--
-- Every ID was checked directly against YouTube (oEmbed: it exists and can be embedded in the hub) on 2026-11-27.
-- Safe to re-run: a video is skipped if its YouTube ID is already anywhere in the resources table (any module, any URL format).
-- After running, open Admin -> Weekly plan and sessions -> "Suggest for every week" to attach them as prep. Week 1 picks from these.
--
-- Where they go:
--   Finding a Real Problem   -> what a startup is, how startups work, a student founder's guide
--   Co-founder Dynamics      -> finding a co-founder, a technical co-founder, equity split, what a CEO does
--   Fundraising in Africa    -> venture capital, angels, accelerators, funding stages, bootstrapping, African and Nigerian ecosystem

BEGIN;

WITH src AS (
  SELECT chapter_id, created_by FROM resources
  WHERE learn_module_id IS NOT NULL ORDER BY created_at ASC LIMIT 1
)
INSERT INTO resources (title, description, resource_type, file_url, visibility, chapter_id, created_by, learn_module_id, created_at)
SELECT v.title, v.description, 'recording', 'https://www.youtube.com/watch?v=' || v.yt_id, 'all',
       src.chapter_id, src.created_by, m.id, now() + (100 + v.ord) * interval '1 second'
FROM (VALUES
  -- What a startup is, and how the startup world works
  (-2, 'Finding a Real Problem', 'k26DOtwPN7s', 'Startup vs Small Business. What''s the difference?',
   'Slidebean (Startups 101) on what separates a startup from a small business: growth, scale, risk and how each is funded. About 7 minutes. Watch this first.'),
  (-1, 'Finding a Real Problem', 'xhnBYdJ2fK8', 'Small Business vs. Startup. 2 Minutes to See Why',
   'Steve Blank, the entrepreneur and Stanford lecturer who wrote the lean startup method, explains in under three minutes why a startup is a different kind of company from a small business.'),
  (1, 'Finding a Real Problem', '8Pi-FVQ0RL8', 'What is a Startup? [Startups Explained]',
   'A short explainer of what a startup is and how it differs from an ordinary small business. Start here if the word is new to you. About 8 minutes.'),
  (2, 'Finding a Real Problem', 'g1WG4D0Aiek', 'The Complete Guide to Startups',
   'A fast tour of how startups work: from an idea to a company, how they are funded, and how the startup ecosystem fits together. About 8 minutes.'),
  (3, 'Finding a Real Problem', 'O5KCB2p6SB8', 'The Student''s Guide To Becoming A Successful Startup Founder',
   'Y Combinator''s advice for students who want to start a startup: how to begin while still in school, how to find an idea and a co-founder, and what to expect. About 24 minutes.'),
  -- Co-founders and the founder's job
  (4, 'Co-founder Dynamics', 'Fk9BCr5pLTU', 'How To Find A Co-Founder',
   'Y Combinator''s Startup School on where to find a co-founder, what to look for, and how to test a working relationship before you commit. About 21 minutes.'),
  (5, 'Co-founder Dynamics', 'prKi3-rUPHc', 'How to Find the Right Co-founder',
   'A longer Y Combinator talk on choosing the right co-founder: complementary skills, shared commitment, and how to tell whether it will work. About 29 minutes.'),
  (6, 'Co-founder Dynamics', 'd7tDaFr5EYA', 'How to Find a Technical Cofounder - Michael Seibel',
   'Michael Seibel of Y Combinator on how a non-technical founder can find a technical co-founder. About 5 minutes.'),
  (7, 'Co-founder Dynamics', '9NhEBVPlJs4', 'How Much Equity to Give Your Cofounder - Michael Seibel',
   'Michael Seibel of Y Combinator on how to split equity between co-founders, and why it should be done early. About 4 minutes.'),
  (8, 'Co-founder Dynamics', 'Xa6zsbXGQ5M', 'Should you be the CEO?',
   'Garry Tan of Y Combinator on whether you should be the CEO of your startup, and what the role asks of you. About 7 minutes.'),
  (9, 'Co-founder Dynamics', 'vz9n-2W33WY', 'What Does a Startup CEO Do: Roles and Responsibilities',
   'Slidebean on what a startup CEO actually does day to day, and how the founders'' roles divide. About 7 minutes.'),
  -- Investors: venture capital, angels, accelerators, funding stages
  (10, 'Fundraising in Africa', 'u8fDxtfw9RI', 'What do venture capitalists actually do?',
   'A plain explanation of what venture capitalists do: how a VC fund raises money, what they look for, and how they make returns. About 7 minutes.'),
  (11, 'Fundraising in Africa', 'a4aUX5u90oA', 'If You Know Nothing About Venture Capital, Watch This First',
   'Forbes in two minutes: the basic idea of venture capital for someone starting from zero.'),
  (12, 'Fundraising in Africa', 'ZEcg1X_ErN0', 'Venture Capital EXPLAINED',
   'What venture capital is, who the investors are, and how funds invest in startups. About 11 minutes.'),
  (13, 'Fundraising in Africa', 'ziO3L124M2I', 'Angel Investors vs Venture Capitalists',
   'The difference between angel investors and venture capital firms: who they are, how much they invest, and when to approach each. About 5 minutes.'),
  (14, 'Fundraising in Africa', '8DVKKMte3M4', 'Startup Accelerators vs Incubators',
   'What accelerators and incubators are, how they differ, and what a startup gets from each. About 6 minutes.'),
  (15, 'Fundraising in Africa', '5GXx5c53c5s', 'Startup Funding Explained: Series A vs Seed',
   'Slidebean on the funding stages: pre-seed, seed and Series A, what each is for, and what investors expect at each. About 15 minutes.'),
  (16, 'Fundraising in Africa', '78Zxx3o55PM', 'How to Raise Startup Funding: EVERYTHING You Need to Know',
   'An overview of raising startup money: the kinds of investors, the stages, equity and dilution, and how a round works. About 12 minutes.'),
  (17, 'Fundraising in Africa', 'D81y-kh11oI', 'Should Your Startup Bootstrap or Raise Venture Capital?',
   'Y Combinator on whether to raise venture capital or grow with your own money, and the trade-offs of each. About 14 minutes.'),
  -- The African and Nigerian startup ecosystem
  (18, 'Fundraising in Africa', '4aZDNO7c8Z8', 'Why Investors Are Piling into African Startups',
   'Bloomberg Originals on why venture capital is flowing into African startups, and what that means for founders. About 16 minutes.'),
  (19, 'Fundraising in Africa', 'iu_r3CF6Mz0', 'Is the Africa Startup Space Ripe for Investment?',
   'Bloomberg Television on the state of the African startup scene and its investors. About 11 minutes.'),
  (20, 'Fundraising in Africa', 'ab1X1DEdxIo', 'Why Lagos Has Become One of Africa''s Leading Tech Hubs',
   'Why Lagos is one of Africa''s leading startup cities: the founders, the investors and the community. About 15 minutes.'),
  (21, 'Fundraising in Africa', '2e3qXws-LS4', 'Secrets to Growing a Thriving Tech Ecosystem in Nigeria',
   'A Startup Lagos expert panel on what it takes to grow a thriving tech ecosystem in Nigeria. About 34 minutes.')
) AS v(ord, module_title, yt_id, title, description)
JOIN learn_modules m
  ON regexp_replace(lower(m.title), '\s+', '', 'g') = regexp_replace(lower(v.module_title), '\s+', '', 'g')
CROSS JOIN src
WHERE NOT EXISTS (
  SELECT 1 FROM resources r WHERE r.file_url LIKE '%' || v.yt_id || '%'
);

COMMIT;

-- Check afterwards: videos per module
-- SELECT m.module_number, m.title, COUNT(r.id) AS total
-- FROM learn_modules m LEFT JOIN resources r ON r.learn_module_id = m.id
-- GROUP BY m.id ORDER BY m.module_number;

-- =====================================================================
-- 50. learn_start_here_v1.sql: Learn: "How Startups Work" first module
-- =====================================================================
-- Learn: a "How Startups Work" starting module, for the Club and the Community (people who are new to all of this).
--
-- It collects the beginner videos added in learn_videos_v4.sql (what a startup is, startup versus small business, how venture
-- capital, angels and accelerators work, the funding stages, and the African and Nigerian startup ecosystem) into one first
-- module, so they are the first thing a new member sees instead of being spread across other modules.
--
--   * Creates the module "How Startups Work" as Module 1. The other modules move down by one number
--     (their order and their videos do not change; the first module simply becomes Module 2, and so on).
--   * Moves the beginner videos into it. The co-founder, CEO and fundraising-mechanics videos stay where they are.
--   * Safe to run again: if the module already exists it only makes sure the videos are in it.
--   * Run learn_videos_v4.sql first (a video that is not in the library yet is simply skipped).
--   * Nothing is posted and nobody is emailed. Progress that members already made (videos marked as watched) is kept.

DO $$
DECLARE
  v_mod UUID;
  v_moved INT;
BEGIN
  SELECT id INTO v_mod FROM learn_modules WHERE lower(trim(title)) = 'how startups work' LIMIT 1;
  IF v_mod IS NULL THEN
    UPDATE learn_modules SET module_number = module_number + 1;
    INSERT INTO learn_modules (module_number, title, description)
      VALUES (1, 'How Startups Work',
              'Start here if the startup world is new to you: what a startup is, how it differs from a small business, who the investors are, and how the startup scene in Africa works.')
      RETURNING id INTO v_mod;
  END IF;

  UPDATE resources SET learn_module_id = v_mod
   WHERE learn_module_id IS DISTINCT FROM v_mod
     AND file_url ~ '(k26DOtwPN7s|xhnBYdJ2fK8|8Pi-FVQ0RL8|g1WG4D0Aiek|O5KCB2p6SB8|wH3TKpALlw4|u8fDxtfw9RI|a4aUX5u90oA|ZEcg1X_ErN0|ziO3L124M2I|8DVKKMte3M4|5GXx5c53c5s|78Zxx3o55PM|D81y-kh11oI|4aZDNO7c8Z8|iu_r3CF6Mz0|ab1X1DEdxIo|2e3qXws-LS4)';
  GET DIAGNOSTICS v_moved = ROW_COUNT;
  RAISE NOTICE 'Moved % videos into "How Startups Work".', v_moved;
END $$;

-- Check afterwards: the new module first, with its videos
-- SELECT m.module_number, m.title, COUNT(r.id) AS items
-- FROM learn_modules m LEFT JOIN resources r ON r.learn_module_id = m.id
-- GROUP BY m.id ORDER BY m.module_number;

-- =====================================================================
-- 51. tools_seed_v1.sql: Build tools starter list (46 tools)
-- =====================================================================
-- Starter list of 46 build tools for the Build tools page. Run database/migrations/tools_v1.sql first.
-- Safe to run again: a tool that is already on the page (same name) is skipped, so nothing is doubled
-- and nothing you edited is overwritten. It adds them to the first chapter, which is where new sign-ups go.
-- Student deals are only marked where the offer could be confirmed: GitHub, JetBrains, Figma and Notion.
-- Prices and offers change, so glance at each tool's own page now and then. Edit or hide any of them in
-- Admin > Run the cohort > Build tools.

INSERT INTO tools (chapter_id, name, category, price, summary, price_note, student_deal, link, status)
SELECT c.id, v.name, v.category, v.price, v.summary, v.price_note, v.student_deal, v.link, 'published'
FROM (SELECT id FROM chapters ORDER BY created_at ASC LIMIT 1) c
CROSS JOIN (VALUES
  ('Figma', 'design', 'freemium', 'Design app screens, websites and clickable prototypes in the browser, together with your team.', 'Free for verified students through Figma for Education', TRUE, 'https://www.figma.com/'),
  ('Canva', 'design', 'freemium', 'Make logos, social posts, posters and pitch decks from templates. No design skills needed.', 'The free plan covers most things you need', FALSE, 'https://www.canva.com/'),
  ('Excalidraw', 'design', 'free', 'Sketch quick diagrams, user flows and wireframes that look hand drawn. Opens in the browser, no account needed.', NULL, FALSE, 'https://excalidraw.com/'),
  ('Coolors', 'design', 'freemium', 'Generate colour palettes for your brand or app in seconds.', NULL, FALSE, 'https://coolors.co/'),
  ('Unsplash', 'design', 'free', 'Free, good-looking photos you can use on your website, deck or posts.', NULL, FALSE, 'https://unsplash.com/'),
  ('CapCut', 'design', 'freemium', 'Edit short videos and reels on your phone or laptop, with captions and templates.', NULL, FALSE, 'https://www.capcut.com/'),
  ('Framer', 'no_code', 'freemium', 'Design and publish a good-looking website without writing code.', 'Free plan to start, paid to use your own domain', FALSE, 'https://www.framer.com/'),
  ('Webflow', 'no_code', 'freemium', 'Build custom websites visually, with more control than most website builders.', NULL, FALSE, 'https://webflow.com/'),
  ('Bubble', 'no_code', 'freemium', 'Build a working web app, with logins and a database, without writing code.', NULL, FALSE, 'https://bubble.io/'),
  ('Glide', 'no_code', 'freemium', 'Turn a spreadsheet into a simple mobile app in an afternoon.', NULL, FALSE, 'https://www.glideapps.com/'),
  ('Softr', 'no_code', 'freemium', 'Build client portals and simple apps on top of Airtable or Google Sheets.', NULL, FALSE, 'https://www.softr.io/'),
  ('Airtable', 'no_code', 'freemium', 'A spreadsheet that works like a database. Good for tracking customers, orders and projects.', NULL, FALSE, 'https://airtable.com/'),
  ('Zapier', 'no_code', 'freemium', 'Connect your apps so things happen on their own, like a form answer adding a row and sending an email.', NULL, FALSE, 'https://zapier.com/'),
  ('Tally', 'no_code', 'freemium', 'Make forms and surveys fast. Good for sign-ups, feedback and waiting lists.', NULL, FALSE, 'https://tally.so/'),
  ('GitHub', 'code', 'freemium', 'Store your code, work with teammates and track every change. Home to most open source projects.', 'Free for verified students through the GitHub Student Developer Pack', TRUE, 'https://github.com/'),
  ('Visual Studio Code', 'code', 'free', 'A free, fast code editor that works for almost any programming language.', NULL, FALSE, 'https://code.visualstudio.com/'),
  ('Replit', 'code', 'freemium', 'Write, run and share code from your browser, with nothing to install.', NULL, FALSE, 'https://replit.com/'),
  ('JetBrains IDEs', 'code', 'paid', 'Professional code editors such as PyCharm and WebStorm, with strong help for finding mistakes.', 'Free for students with a school email (educational use only)', TRUE, 'https://www.jetbrains.com/'),
  ('Postman', 'code', 'freemium', 'Test and explore APIs without writing a whole program first.', NULL, FALSE, 'https://www.postman.com/'),
  ('Cursor', 'ai', 'freemium', 'An AI code editor that can write, explain and fix code with you.', NULL, FALSE, 'https://cursor.com/'),
  ('Lovable', 'ai', 'freemium', 'Describe an app in plain words and get a working first version to react to.', NULL, FALSE, 'https://lovable.dev/'),
  ('Supabase', 'data', 'freemium', 'A ready-made database, logins and file storage for your app. A good first backend.', 'Free plan is enough to build and launch a first version', FALSE, 'https://supabase.com/'),
  ('Firebase', 'data', 'freemium', 'Google''s backend for apps: database, logins and hosting, with a free starter plan.', NULL, FALSE, 'https://firebase.google.com/'),
  ('ChatGPT', 'ai', 'freemium', 'Ask questions, draft text, brainstorm ideas and get help with code.', NULL, FALSE, 'https://chatgpt.com/'),
  ('Claude', 'ai', 'freemium', 'An AI assistant for writing, research, coding and working through problems step by step.', NULL, FALSE, 'https://claude.ai/'),
  ('Gemini', 'ai', 'freemium', 'Google''s AI assistant, handy for research, writing and summaries.', NULL, FALSE, 'https://gemini.google.com/'),
  ('Perplexity', 'ai', 'freemium', 'An AI search tool that answers with sources, good for quick research.', NULL, FALSE, 'https://www.perplexity.ai/'),
  ('NotebookLM', 'ai', 'freemium', 'Upload your notes and documents, then ask questions or get summaries and study guides from them.', NULL, FALSE, 'https://notebooklm.google.com/'),
  ('Vercel', 'hosting', 'freemium', 'Put a website or web app online in minutes and update it every time you push code.', 'Free hobby plan for personal projects', FALSE, 'https://vercel.com/'),
  ('Netlify', 'hosting', 'freemium', 'Host websites with a free plan and simple drag-and-drop or Git-based publishing.', NULL, FALSE, 'https://www.netlify.com/'),
  ('Cloudflare', 'hosting', 'freemium', 'Domains, faster websites and security, with a useful free plan.', NULL, FALSE, 'https://www.cloudflare.com/'),
  ('Render', 'hosting', 'freemium', 'Host web apps, APIs and databases without managing servers yourself.', NULL, FALSE, 'https://render.com/'),
  ('Namecheap', 'hosting', 'paid', 'Buy a domain name for your project, such as yourstartup.com.', 'You pay for the domain each year', FALSE, 'https://www.namecheap.com/'),
  ('Paystack', 'payments', 'freemium', 'Accept card and bank payments from customers in Nigeria and other African countries.', 'No monthly fee; you pay a small fee per sale', FALSE, 'https://paystack.com/'),
  ('Flutterwave', 'payments', 'freemium', 'Accept payments and send money across Africa, with a checkout you can add to your site.', 'No monthly fee; you pay a small fee per sale', FALSE, 'https://flutterwave.com/'),
  ('Mailchimp', 'marketing', 'freemium', 'Send email newsletters and keep a simple list of your customers.', NULL, FALSE, 'https://mailchimp.com/'),
  ('Buffer', 'marketing', 'freemium', 'Plan and schedule posts across your social accounts from one place.', NULL, FALSE, 'https://buffer.com/'),
  ('WhatsApp Business', 'marketing', 'free', 'A free business app on WhatsApp with a catalogue, quick replies and labels. Great for early customers.', NULL, FALSE, 'https://business.whatsapp.com/'),
  ('Google Analytics', 'data', 'free', 'See how many people visit your website and where they come from.', NULL, FALSE, 'https://analytics.google.com/'),
  ('PostHog', 'data', 'freemium', 'See what users do in your app: clicks, funnels and session recordings.', NULL, FALSE, 'https://posthog.com/'),
  ('Notion', 'productivity', 'freemium', 'Notes, docs, tasks and wikis in one place for you and your team.', 'Free Education plan for verified college and university students', TRUE, 'https://www.notion.com/'),
  ('Trello', 'productivity', 'freemium', 'Simple boards to see who is doing what and what is next.', NULL, FALSE, 'https://trello.com/'),
  ('Linear', 'productivity', 'freemium', 'Fast issue tracking for small software teams.', NULL, FALSE, 'https://linear.app/'),
  ('Miro', 'productivity', 'freemium', 'An online whiteboard for brainstorming, mapping customer journeys and running workshops.', NULL, FALSE, 'https://miro.com/'),
  ('Loom', 'productivity', 'freemium', 'Record your screen and voice to explain or demo something quickly.', NULL, FALSE, 'https://www.loom.com/'),
  ('Calendly', 'productivity', 'freemium', 'Let people book time with you without the back and forth.', NULL, FALSE, 'https://calendly.com/')
) AS v(name, category, price, summary, price_note, student_deal, link)
WHERE NOT EXISTS (SELECT 1 FROM tools t WHERE t.chapter_id = c.id AND lower(t.name) = lower(v.name));

-- =====================================================================
-- 52. opportunities_seed_v3.sql: Opportunities board: startup programmes
-- =====================================================================
-- Opportunities seed v3: startup programmes grouped by who can apply.
-- Replaces the earlier v2 seed. Safe to re-run: it first removes the earlier copies of
-- these 27 programmes (only ones with no poster, so anything an admin added by hand is kept),
-- then adds them again. Needs opportunities_v1.sql first.
-- Researched 6 Nov 2026; terms change often, so members are told to confirm on the page.

DELETE FROM opportunities WHERE posted_by IS NULL AND title IN (
  'The Pitch by Deel',
  'Microsoft for Startups Founders Hub',
  'PostHog for Startups',
  'AWS Activate (Founders package)',
  'Cloudflare for Startups',
  'Google for Startups Cloud Program',
  'Notion for Startups',
  'ElevenLabs Startup Grants',
  'NVIDIA Inception',
  'Vercel for Startups',
  'Claude for Startups',
  'Tony Elumelu Foundation Entrepreneurship Programme',
  'Orange Corners Nigeria Incubation Programme (Cohort 16)',
  'GitHub Student Developer Pack',
  'MongoDB for Startups',
  'Anzisha Prize Venture Building Fellowship 2027',
  'NIMASA National Innovation Hackathon',
  'Ogun Digital Summit 2026 Hackathon',
  'Microsoft Imagine Cup 2027',
  'Hult Prize 2027',
  'Y Combinator',
  'Figma for Education',
  'Mixpanel for Startups',
  'Intercom Early Stage Program',
  'HubSpot for Startups',
  '100x Impact (LSE) Scale-up Programme',
  'Melton Foundation Global Solvers Accelerator 2027'
);

INSERT INTO opportunities (chapter_id, title, kind, organisation, description, link, location, deadline, status)
SELECT c.id, v.title, v.kind, v.organisation, v.description, v.link, v.location, v.deadline::date, v.status
FROM chapters c
CROSS JOIN (VALUES
  ('The Pitch by Deel', 'competition', 'Deel',
   E'Fit for you: Good if you already have a startup idea and a real customer.\nYou get: Up to $50,000 for up to 100 regional winners. Up to $1M (SAFE investment) for global champions.\nWho can apply: Pre-seed, seed and early Series A startups. No cost to apply.\nYou need: To pick one main region. One application covers the whole programme.\nHeads up: The 2026 round is confirmed and applications close two weeks before each regional event. A 2027 round is announced but the dates are not confirmed, so check the page.',
   'https://www.deel.com/the-pitch-by-deel/apply/', 'Regional events, then a global final', NULL, 'published'),
  ('Tony Elumelu Foundation Entrepreneurship Programme', 'grant', 'Tony Elumelu Foundation',
   E'Fit for you: High for members with a real business idea or an early business.\nYou get: $5,000 in non-refundable seed capital, plus business training, mentoring and a place in a large African founder network.\nWho can apply: Entrepreneurs from any of the 54 African countries, in any sector. Reported rule: the business is 0 to 5 years old. Free to apply.\nYou need: A TEFConnect account and the online application. One person applies per business.\nHeads up: The 2026 deadline was 1 March. The 2027 dates are not officially confirmed yet, so watch the Foundation page and apply early when it opens.',
   'https://www.tonyelumelufoundation.org/', 'Online, then the TEF Forum', NULL, 'published'),
  ('Orange Corners Nigeria Incubation Programme (Cohort 16)', 'fellowship', 'Orange Corners',
   E'Fit for you: Worth a look if you are building a business and can commit to a programme.\nYou get: An incubation programme for young Nigerian entrepreneurs.\nWho can apply: Check the page for the exact age, business stage and location rules.\nYou need: To apply online before the deadline.\nHeads up: The 30 November 2026 deadline comes from a single listing we could not confirm on the official page, so check it first. We could not verify the funding amount or the exact rules.',
   'https://orangecorners.com/', 'Nigeria', '2026-11-30', 'published'),
  ('GitHub Student Developer Pack', 'perk', 'GitHub',
   E'Fit for you: High. Made for students and free.\nYou get: Free developer tools, cloud credits and discounts from many partners, claimed one by one after you are verified.\nWho can apply: Students aged 13 or over who are enrolled in a degree or diploma course. Teachers and staff are excluded.\nYou need: A GitHub account and proof you are enrolled (for example a student email or school ID).\nHeads up: Verification lasts about 2 years, then you renew. Some reports say Copilot student sign-ups are paused, so check before you rely on it.\nStage: start',
   'https://education.github.com/pack', 'Online', NULL, 'published'),
  ('MongoDB for Startups', 'credits', 'MongoDB',
   E'Fit for you: Medium to high if your product needs a database.\nYou get: Up to $5,000 in MongoDB Atlas (cloud database) credits, valid for 12 months, plus technical help.\nWho can apply: Early-stage product companies (Series A or earlier). Nigeria is on the eligible countries list.\nYou need: A real product company, not an agency or consultancy.\nHeads up: A startup can only use the programme once. Confirm the current amount on the page.\nStage: build',
   'https://www.mongodb.com/startups', 'Online', NULL, 'published'),
  ('Anzisha Prize Venture Building Fellowship 2027', 'fellowship', 'African Leadership Academy',
   E'Fit for you: High for members aged 15 to 22 who have already started something.\nYou get: A venture-building fellowship with prizes. Coverage says up to $40,000 in prizes, but reports differ.\nWho can apply: Young Africans aged 15 to 22 who hold a valid national ID or passport and have already launched a business, project or venture. Free to apply.\nYou need: Proof of what you have started and your ID.\nHeads up: Most sources give 10 November 2026 as the deadline, one says 30 November. Treat 10 November as the real one. Fellows are announced in May 2027.',
   'https://www.anzishaprize.org/', 'Online', '2026-11-10', 'published'),
  ('NIMASA National Innovation Hackathon', 'hackathon', 'NIMASA',
   E'Fit for you: Good if you can build for the sea, ports, shipping or fishing.\nYou get: A national hackathon for young Nigerian innovators in the maritime and blue economy.\nWho can apply: Individuals or teams. Check the page for the exact age and student rules.\nYou need: An idea or prototype for the blue economy.\nHeads up: Applications close 13 November 2026 and the event runs 8 to 10 December 2026. We found this on one listing, so confirm on NIMASA''s page.',
   'https://yeshub.ng/apply-to-nimasa-national-innovation-hackathon/', 'Nigeria', '2026-11-13', 'published'),
  ('Ogun Digital Summit 2026 Hackathon', 'hackathon', 'Ogun State',
   E'Fit for you: High for students who like building.\nYou get: Cash prizes of N2.5M, N1.5M and N1M for the top three teams.\nWho can apply: Students of universities, polytechnics and colleges of education. Teams of 2 to 5 with a team leader.\nYou need: A team and a working idea to show.\nHeads up: The showcase is on 25 November 2026. We could not find the application deadline, so check the page now.',
   'https://www.afterschoolafrica.com/123200/ogun-digital-summit-hackathon/', 'Ogun State', '2026-11-25', 'published'),
  ('Microsoft Imagine Cup 2027', 'competition', 'Microsoft',
   E'Fit for you: Good if you can build a software prototype with a team.\nYou get: Cash prizes and Microsoft support. One listing says $50,000 for the Launch Track and $100,000 for the Scale Track.\nWho can apply: Student teams of up to 4, aged 18 or over and enrolled in a school or university.\nYou need: A team and a prototype or early product.\nHeads up: Sources disagree on the format and the date (8 January or 28 February 2027). Read the official rules first.',
   'https://imaginecup.microsoft.com/', 'Online', '2027-01-08', 'published'),
  ('Hult Prize 2027', 'competition', 'Hult Prize Foundation',
   E'Fit for you: High for student teams who want to solve a big social problem.\nYou get: $1M in seed capital for the winning team, after campus, national and regional rounds.\nWho can apply: University students in teams. Sources say 2 to 4 members, with at least one currently enrolled.\nYou need: A team and a social-impact business idea.\nHeads up: We could not find an official 2027 date or a Nigerian campus host. Check the Hult Prize page before you plan around it.',
   'https://www.hultprize.org/', 'Campus and online', NULL, 'published'),
  ('Y Combinator', 'grant', 'Y Combinator',
   E'Fit for you: Low for now. Aim for it once you have a product and some users.\nYou get: Funding and a three-month programme in San Francisco. Reported amounts differ, so check the page.\nWho can apply: Any startup in any country.\nYou need: A clear idea, a founding team and ideally real progress.\nHeads up: The Winter 2027 deadline was 2 November 2026. You can apply for a later batch.',
   'https://www.ycombinator.com/apply', 'San Francisco', NULL, 'published'),
  ('Figma for Education', 'perk', 'Figma',
   E'Fit for you: High for any student who designs, or builds an app or website.\nYou get: Figma’s paid plan free for a year.\nWho can apply: Students in higher education.\nYou need: Your school email. Verification goes through SheerID and can take a few days.\nHeads up: Do not change the email on your Figma account after you verify, or the free access is removed. You reapply each year.\nStage: start',
   'https://www.figma.com/education/', 'Online', NULL, 'published'),
  ('Mixpanel for Startups', 'credits', 'Mixpanel',
   E'Fit for you: Good once your app has users.\nYou get: Your first year of Mixpanel free on the Startup plan (up to 1 billion events a year).\nWho can apply: Companies incorporated less than 5 years ago that have raised $8M or less and are not on a paid plan.\nYou need: A company and a product to measure.\nHeads up: The free year does not renew. Older $50,000 credit offers have ended.\nStage: build',
   'https://docs.mixpanel.com/docs/pricing/startup-program', 'Online', NULL, 'published'),
  ('Intercom Early Stage Program', 'perk', 'Intercom',
   E'Fit for you: Medium. Useful once you have customers to talk to.\nYou get: A big discount on Intercom for your first year. The exact discount varies by source, so check the page.\nWho can apply: Startups that have raised up to $10M, have fewer than 15 employees and are not yet Intercom customers.\nYou need: A real company and customers.\nHeads up: These terms apply to sign-ups from 29 June 2026. Older pages list tighter rules.\nStage: build',
   'https://www.intercom.com/help/en/articles/15359850-early-stage-program', 'Online', NULL, 'published'),
  ('HubSpot for Startups', 'perk', 'HubSpot',
   E'Fit for you: Low for now. You usually need a partner first.\nYou get: Up to 90% off HubSpot Professional or Enterprise in year one, then smaller discounts in years two and three.\nWho can apply: Pre-seed to Series A startups (under $20M raised) linked to an approved investor or accelerator.\nYou need: Proof of that partner link.\nHeads up: Sources disagree on who qualifies, so check HubSpot’s page.\nStage: partner',
   'https://www.hubspot.com/startups', 'Online', NULL, 'published'),
  ('100x Impact (LSE) Scale-up Programme', 'grant', '100x Impact, London School of Economics',
   E'Fit for you: Low for now. It is for ventures that are already scaling, not for ideas.\nYou get: Up to \u00a3150,000 in funding, a 16-week programme on growth, fundraising and impact measurement, and access to funders and advisers. Follow-on funding may be available.\nWho can apply: For-profit and nonprofit ventures worldwide, including Africa, working on climate, healthcare, education or fairer economies.\nYou need: Measurable impact, at least 4 full-time paid employees and a credible plan to reach hundreds of millions of people.\nHeads up: The 2026 deadline was 2 November 2026, so it is closed. Come back for the next round.\nStage: partner',
   'https://lnkd.in/dgF_9dGH', 'London, open to Africa', '2026-11-02', 'archived'),
  ('Melton Foundation Global Solvers Accelerator 2027', 'fellowship', 'Melton Foundation',
   E'Fit for you: High for members aged 20 to 35 who already work on a social problem in their community.\nYou get: An online peer-learning accelerator from April to November 2027, plus an in-person Co-Lab planned for July 2027.\nWho can apply: Emerging changemakers aged 20 to 35 from anywhere in the world who are already working on social impact.\nYou need: Two references and your own application. AI-written applications may be rejected.\nCost: Applying is free. If you are selected there is a $900 fee, and you can ask for a 20%, 50% or 80% scholarship. Asking does not affect selection.\nHeads up: The deadline is 15 November 2026. Sources disagree on the exact length, so confirm on the page.',
   'https://meltonfoundation.org/global-solvers-accelerator/', 'Online, plus an in-person Co-Lab', '2026-11-15', 'published'),
  ('Microsoft for Startups Founders Hub', 'credits', 'Microsoft',
   E'Fit for you: High. One of the easiest to get into.\nYou get: Up to $150,000 in Azure credits that unlock in stages. About $5,000 after business verification.\nWho can apply: Anyone building software or an AI product. No funding needed.\nYou need: A personal Microsoft account (not a school account) and a simple website or profile.\nHeads up: Credits unlock as you grow, so you will not get the full amount on day one.\nStage: start',
   'https://www.microsoft.com/en-us/startups', 'Online', NULL, 'published'),
  ('PostHog for Startups', 'credits', 'PostHog',
   E'Fit for you: High for any app or website you are building.\nYou get: $50,000 in credits for product analytics, session replay and feature flags. Valid for 12 months.\nWho can apply: Companies under 2 years old that have raised under $5M and are not acquired.\nYou need: A PostHog account.\nHeads up: Approval is quick and checked afterwards, so apply honestly.\nStage: start',
   'https://posthog.com/startups', 'Online', NULL, 'published'),
  ('AWS Activate (Founders package)', 'credits', 'Amazon Web Services',
   E'Fit for you: High once you have an early product and a simple website.\nYou get: $1,000 in AWS credits. Some founders can get up to $5,000 more.\nWho can apply: Self-funded or pre-Series B startups founded in the last 10 years.\nYou need: A website or company profile, an AWS Builder ID and a new AWS account.\nHeads up: Bigger Portfolio credits come through an accelerator or investor partner.\nStage: build',
   'https://aws.amazon.com/startups/credits', 'Online', NULL, 'published'),
  ('Cloudflare for Startups', 'credits', 'Cloudflare',
   E'Fit for you: Medium to high. Use the bootstrapped route if you have raised under $50,000.\nYou get: About $5,000 in credits for bootstrapped startups. Up to $250,000 through approved partners. Valid up to a year.\nWho can apply: Technology startups with some sign of traction.\nYou need: A website, a company LinkedIn page and a working email address.\nHeads up: Credits cover Cloudflare products only. Confirm the current amounts on the page.\nStage: build',
   'https://www.cloudflare.com/startups/', 'Online', NULL, 'published'),
  ('Google for Startups Cloud Program', 'credits', 'Google Cloud',
   E'Fit for you: Medium. Best once you have a working first version and a business model.\nYou get: From about $2,000 in Google Cloud credits (Start tier).\nWho can apply: Early startups with a working first version (MVP).\nYou need: A clear business model and a company website.\nHeads up: Higher tiers (up to $350,000, with an AI track) are for funded or AI-first companies and usually need an investor or partner. Google decides each application.\nStage: build',
   'https://cloud.google.com/startup', 'Online', NULL, 'published'),
  ('Notion for Startups', 'perk', 'Notion',
   E'Fit for you: High. Easy to get and useful for any team.\nYou get: About 3 months of a paid Notion plan with AI if you apply directly. Up to 6 months with a partner code.\nWho can apply: Teams under 100 people that are new to paid Notion.\nYou need: A public company website and a company email address.\nHeads up: Ask the Venture Built team or an accelerator you belong to for a partner code.\nStage: build',
   'https://www.notion.com/startups', 'Online', NULL, 'published'),
  ('ElevenLabs Startup Grants', 'perk', 'ElevenLabs',
   E'Fit for you: Good if your product uses voice or audio.\nYou get: 12 months of free AI voice. About 33 million credits, roughly 680 hours of audio (worth over $4,000).\nWho can apply: Startups with fewer than 25 people, anywhere in the world.\nYou need: A business email and a description of your voice use case. One application per company.\nHeads up: You must show the ElevenLabs Grants logo on your site for the 12 months.\nStage: build',
   'https://elevenlabs.io/startup-grants', 'Online', NULL, 'published'),
  ('NVIDIA Inception', 'credits', 'NVIDIA',
   E'Fit for you: Medium. For startups building with AI.\nYou get: Training credits, software tools, partner cloud credits and better prices on NVIDIA products. Free to join, no equity taken.\nWho can apply: Incorporated AI startups. Revenue is not required.\nYou need: A registered company, a working website and two contacts (one technical, one business).\nHeads up: Benefits differ by member. Not everyone gets GPU time.\nStage: partner',
   'https://www.nvidia.com/en-us/startups/', 'Online', NULL, 'published'),
  ('Vercel for Startups', 'credits', 'Vercel',
   E'Fit for you: Low for now. You need a partner first.\nYou get: Up to $30,000 in Vercel credits.\nWho can apply: Startups that have raised Series A or less, within 12 months of their last round.\nYou need: Proof you belong to an approved Vercel partner, such as an accelerator or investor.\nHeads up: The hub itself runs fine on the free plan.\nStage: partner',
   'https://vercel.com/startups/credits', 'Online', NULL, 'published'),
  ('Claude for Startups', 'perk', 'Anthropic',
   E'Not open right now: the current group is full and new applications are paused.\nYou get: Up to $45,000 in partner discounts and credits, plus events and live sessions for founders building with Claude.\nHeads up: Join the newsletter on the page to hear when the next group opens. We will switch this on then.\nStage: partner',
   'https://claude.com/programs/startups', 'Online', NULL, 'archived')
) AS v(title, kind, organisation, description, link, location, deadline, status);

-- =====================================================================
-- 53. cohort1_timetable_ALL.sql: Cohort 1 timetable (12 weeks, Lagos time)
-- =====================================================================
-- Cohort 1 timetable, all in one: puts the 16 classes in (Lagos time) and joins them into 12 calendar weeks.
-- HOW TO RUN: paste ALL of this into a new Supabase SQL Editor tab, click inside it, press Ctrl+A, then click Run.
-- (Do not run a partial selection: starting in the middle of a comment line gives a syntax error.)

-- Cohort 1 timetable: puts the 16 dates and times from the "Cohort 1 timetable" PDF into the hub.
--
--   * Masterclasses are PHYSICAL, at Opolo Hub. Webinars are ONLINE.
--   * Times are Lagos time (WAT, UTC+1), stored correctly.
--   * The weeks are renamed and renumbered to match the timetable (Weeks 1 to 15, then the Final Grand Pitch).
--     Every existing week keeps its lessons, assignments, prep resources and RSVPs; only its number and title change.
--   * A session that already exists in a week (for example the Kickoff) is UPDATED, so its RSVPs are kept.
--   * Safe to run again: the renumbering only happens once, and the sessions are simply updated to match.
--   * It does NOT post announcements or send emails. Tell students about the new times yourself.
--   * Three rows say "TBC" in the PDF (Selection, Rehearsal, Grand Pitch). They are added with a placeholder time of
--     10:00 AM and "(time to be confirmed)" in the title. Fix them with the new Edit button in Weekly plan & sessions.
--   * Webinars are added as open webinars (scope "network"), the hub's normal setting, so Community members can see them.
--     Meeting links are not in the PDF: add each one with Edit.
--
-- If it says no Cohort named "Cohort 1" was found, nothing was changed: check the cohort's name on the Cohorts page.

DO $$
DECLARE
  v_cohort UUID;
  v_chapter UUID;
  r RECORD;
  v_week UUID;
  v_sess UUID;
  v_count INT;
BEGIN
  SELECT id, chapter_id INTO v_cohort, v_chapter
    FROM cohorts WHERE kind = 'program' AND lower(trim(name)) = 'cohort 1' ORDER BY created_at LIMIT 1;
  IF v_cohort IS NULL THEN
    RAISE NOTICE 'No Cohort named Cohort 1 was found, so this block was skipped.'; RETURN;
  END IF;

  -- 1. The weeks, matched to the timetable. Old week 8 (Business model) becomes Week 6, old 9 (Unit economics) Week 7,
  --    old 6 (How investors read a market) Week 9, old 7 (First 10 customers) Traction week (12) and old 12 (Pitch teardown) Week 13.
  IF NOT EXISTS (SELECT 1 FROM weeks WHERE cohort_id = v_cohort AND week_number = 15) THEN
    UPDATE weeks SET week_number = week_number + 1000 WHERE cohort_id = v_cohort;
    FOR r IN SELECT * FROM (VALUES
      (1,    1,  'Kickoff: fundamentals, team and co-builders',               'masterclass'),
      (2,    2,  'Problem breakdown and validation',                          'masterclass'),
      (3,    3,  'Solution validation and MVP',                               'masterclass'),
      (4,    4,  'Validating the problem, building version one',              'webinar'),
      (5,    5,  'Market sizing, competition and differentiation',            'masterclass'),
      (8,    6,  'Business model, PMF and early customers',                   'masterclass'),
      (9,    7,  'Unit economics and financial modelling',                    'masterclass'),
      (NULL, 8,  'Unit economics: an investor reviews your models',           'webinar'),
      (6,    9,  'What''s your moat? How investors read a market',            'webinar'),
      (10,   10, 'Fundraising 101: SAFEs, caps, cap tables',                  'masterclass'),
      (11,   11, 'When to raise and why, plus legal basics',                  'webinar'),
      (7,    12, 'Traction week: founders show their progress',              'masterclass'),
      (12,   13, 'Storytelling and pitch prep: live deck teardown',           'webinar'),
      (NULL, 14, 'Selection: best 10 pitch to a panel of 4 investors and 1 founder', 'grand_pitch'),
      (NULL, 15, 'Rehearsal before the Grand Pitch',                          'grand_pitch'),
      (99,   99, 'Grand Pitch and exhibition, Venture Built Summit',          'grand_pitch')
    ) AS m(old_n, new_n, title, format) LOOP
      UPDATE weeks SET week_number = r.new_n, title = r.title, format = r.format
        WHERE cohort_id = v_cohort AND week_number = r.old_n + 1000;
      IF NOT FOUND THEN
        INSERT INTO weeks (cohort_id, week_number, title, format) VALUES (v_cohort, r.new_n, r.title, r.format);
      END IF;
    END LOOP;
    -- Any extra week someone added by hand is kept, moved out of the way (e.g. an old Week 13 becomes Week 113).
    UPDATE weeks SET week_number = week_number - 900 WHERE cohort_id = v_cohort AND week_number > 1000;
  END IF;

  -- 2. The sessions: date and time (Lagos time), physical or online.
  FOR r IN SELECT * FROM (VALUES
    (1,  '2026-11-27 17:00', 'Kickoff: fundamentals, team and co-builders',                                  'masterclass', 'chapter', 'Opolo Hub'),
    (2,  '2026-12-04 16:00', 'Problem breakdown and validation',                                             'masterclass', 'chapter', 'Opolo Hub'),
    (3,  '2026-12-11 16:00', 'Solution validation and MVP',                                                  'masterclass', 'chapter', 'Opolo Hub'),
    (4,  '2026-12-12 11:00', 'Validating the problem, building version one',                                 'webinar',     'network', 'Online'),
    (5,  '2026-12-18 16:00', 'Market sizing, competition and differentiation',                               'masterclass', 'chapter', 'Opolo Hub'),
    (6,  '2026-12-19 11:00', 'Business model, PMF and early customers',                                      'masterclass', 'chapter', 'Opolo Hub'),
    (7,  '2026-12-22 16:00', 'Unit economics and financial modelling',                                       'masterclass', 'chapter', 'Opolo Hub'),
    (8,  '2027-01-09 11:00', 'Unit economics: an investor reviews your models',     'webinar',     'network', 'Online'),
    (9,  '2027-01-16 11:00', 'What''s your moat? How investors read a market',              'webinar',     'network', 'Online'),
    (10, '2027-01-22 16:00', 'Fundraising 101: SAFEs, caps, cap tables',                                     'masterclass', 'chapter', 'Opolo Hub'),
    (11, '2027-01-23 11:00', 'When to raise and why, plus legal basics',               'webinar',     'network', 'Online'),
    (12, '2027-01-30 11:00', 'Traction week: founders show their progress',                                  'masterclass', 'chapter', 'Opolo Hub'),
    (13, '2027-02-06 11:00', 'Storytelling and pitch prep: live deck teardown',         'webinar',     'network', 'Online'),
    (14, '2027-02-13 10:00', 'Selection: best 10 pitch to a panel of 4 investors and 1 founder (time to be confirmed)', 'grand_pitch', 'chapter', 'To be confirmed'),
    (15, '2027-02-19 10:00', 'Rehearsal before the Grand Pitch (time to be confirmed)',                      'grand_pitch', 'chapter', 'To be confirmed'),
    (99, '2027-02-20 10:00', 'Grand Pitch and exhibition, Venture Built Summit (time to be confirmed)',      'grand_pitch', 'chapter', 'To be confirmed')
  ) AS s(week_no, starts_local, title, format, scope, location) LOOP
    SELECT id INTO v_week FROM weeks WHERE cohort_id = v_cohort AND week_number = r.week_no;
    IF v_week IS NULL THEN CONTINUE; END IF;
    SELECT count(*) INTO v_count FROM sessions WHERE week_id = v_week;
    IF v_count > 1 THEN
      RAISE NOTICE 'Week % already had % sessions: the earliest was updated, the others were left alone (remove extras with the Remove button).', r.week_no, v_count;
    END IF;
    SELECT id INTO v_sess FROM sessions WHERE week_id = v_week ORDER BY starts_at, created_at LIMIT 1;
    IF v_sess IS NOT NULL THEN
      UPDATE sessions SET title = r.title, format = r.format, scope = r.scope, location = r.location,
             chapter_id = v_chapter, cohort_id = v_cohort, ends_at = NULL,
             starts_at = ((r.starts_local || '+01')::timestamptz AT TIME ZONE 'UTC')
       WHERE id = v_sess;
    ELSE
      INSERT INTO sessions (week_id, chapter_id, cohort_id, format, scope, title, starts_at, location)
      VALUES (v_week, v_chapter, v_cohort, r.format, r.scope, r.title, ((r.starts_local || '+01')::timestamptz AT TIME ZONE 'UTC'), r.location);
    END IF;
  END LOOP;
END $$;

-- Check afterwards (expect 16 rows, Fridays at 4:00 PM and Saturdays at 11:00 AM Lagos time):
-- SELECT w.week_number, s.title, s.format, s.location,
--        to_char(s.starts_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Lagos', 'Dy DD Mon YYYY HH12:MI AM') AS lagos_time
-- FROM sessions s JOIN weeks w ON w.id = s.week_id
-- WHERE w.cohort_id = (SELECT id FROM cohorts WHERE lower(trim(name)) = 'cohort 1' AND kind = 'program' LIMIT 1)
-- ORDER BY w.week_number;

-- Cohort 1: fit the weeks to the real calendar (12 weeks, not 16).
--
-- Run this AFTER cohort1_timetable_v1.sql. That file put the 16 classes in as 16 separate weeks, but several classes fall
-- in the same calendar week (for example Fri 11 Dec and Sat 12 Dec). This file joins those into one week each:
--
--   Week  1  Fri 27 Nov                    Kickoff
--   Week  2  Fri 4 Dec                     Problem breakdown and validation
--   Week  3  Fri 11 Dec + Sat 12 Dec       Solution validation and MVP (+ webinar)
--   Week  4  Fri 18 Dec + Sat 19 Dec       Market sizing, competition + business model
--   Week  5  Tue 22 Dec                    Unit economics and financial modelling (then the holiday)
--   Week  6  Sat 9 Jan                     Unit economics webinar
--   Week  7  Sat 16 Jan                    Moat webinar
--   Week  8  Fri 22 Jan + Sat 23 Jan       Fundraising 101 (+ webinar)
--   Week  9  Sat 30 Jan                    Traction week
--   Week 10  Sat 6 Feb                     Storytelling and pitch prep
--   Week 11  Sat 13 Feb                    Selection
--   Week 12  Fri 19 Feb + Sat 20 Feb       Rehearsal and Grand Pitch
--
-- Nothing is lost: when two weeks join, the sessions (with their RSVPs and check-ins), assignments and prep resources of
-- both end up in the joined week. Safe to run again: if it is already done it says so and changes nothing.
-- It does NOT post announcements or send emails.

DO $$
DECLARE
  v_cohort UUID;
  r RECORD;
  v_keep UUID;
  v_gone UUID;
BEGIN
  SELECT id INTO v_cohort
    FROM cohorts WHERE kind = 'program' AND lower(trim(name)) = 'cohort 1' ORDER BY created_at LIMIT 1;
  IF v_cohort IS NULL THEN
    RAISE NOTICE 'No Cohort named Cohort 1 was found, so this block was skipped.'; RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM weeks WHERE cohort_id = v_cohort AND week_number = 13) THEN
    IF EXISTS (SELECT 1 FROM weeks WHERE cohort_id = v_cohort AND week_number = 12 AND title ILIKE 'Rehearsal%') THEN
      RAISE NOTICE 'Already done: Cohort 1 is already in 12 weeks. Nothing was changed.';
      RETURN;
    END IF;
    RAISE EXCEPTION 'Run cohort1_timetable_v1.sql first, then this file. Nothing was changed.';
  END IF;

  -- 1. Join the weeks that share a calendar week: (week that goes away, week that stays), by the numbers v1 gave them.
  FOR r IN SELECT * FROM (VALUES (4, 3), (6, 5), (11, 10), (99, 15)) AS j(gone_n, keep_n) LOOP
    SELECT id INTO v_gone FROM weeks WHERE cohort_id = v_cohort AND week_number = r.gone_n;
    SELECT id INTO v_keep FROM weeks WHERE cohort_id = v_cohort AND week_number = r.keep_n;
    IF v_gone IS NULL OR v_keep IS NULL THEN CONTINUE; END IF;
    UPDATE sessions    SET week_id = v_keep WHERE week_id = v_gone;
    UPDATE assignments SET week_id = v_keep WHERE week_id = v_gone;
    BEGIN
      INSERT INTO week_resources (week_id, resource_id, position, added_by)
        SELECT v_keep, resource_id, 50 + position, added_by FROM week_resources WHERE week_id = v_gone
        ON CONFLICT DO NOTHING;
    EXCEPTION WHEN undefined_table THEN NULL;   -- prep_v1.sql not run yet: nothing to move
    END;
    -- Removing the emptied week also clears its leftover prep rows.
    DELETE FROM weeks WHERE id = v_gone;
  END LOOP;

  -- 2. Renumber and retitle the 12 weeks.
  UPDATE weeks SET week_number = week_number + 1000 WHERE cohort_id = v_cohort;
  FOR r IN SELECT * FROM (VALUES
    (1,  1,  'Kickoff: fundamentals, team and co-builders',                       'masterclass'),
    (2,  2,  'Problem breakdown and validation',                                  'masterclass'),
    (3,  3,  'Solution validation and MVP',                                       'masterclass'),
    (5,  4,  'Market sizing, competition and business model',                     'masterclass'),
    (7,  5,  'Unit economics and financial modelling',                            'masterclass'),
    (8,  6,  'Unit economics: an investor reviews your models',                   'webinar'),
    (9,  7,  'What''s your moat? How investors read a market',                    'webinar'),
    (10, 8,  'Fundraising 101: SAFEs, caps, cap tables, and when to raise',       'masterclass'),
    (12, 9,  'Traction week: founders show their progress',                       'masterclass'),
    (13, 10, 'Storytelling and pitch prep: live deck teardown',                   'webinar'),
    (14, 11, 'Selection: best 10 pitch to a panel of 4 investors and 1 founder',  'grand_pitch'),
    (15, 12, 'Rehearsal and the Grand Pitch, Venture Built Summit',               'grand_pitch')
  ) AS m(old_n, new_n, title, format) LOOP
    UPDATE weeks SET week_number = r.new_n, title = r.title, format = r.format
      WHERE cohort_id = v_cohort AND week_number = r.old_n + 1000;
  END LOOP;
  -- Any week someone added by hand is kept, after Week 12 (e.g. an old Week 20 becomes Week 120).
  UPDATE weeks SET week_number = week_number - 900 WHERE cohort_id = v_cohort AND week_number > 1000;
END $$;

-- Check afterwards (expect 12 weeks and 16 sessions):
-- SELECT w.week_number, w.title, count(s.id) AS sessions,
--        string_agg(to_char(s.starts_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Lagos', 'Dy DD Mon HH12:MI AM'), ', ' ORDER BY s.starts_at) AS when_lagos
-- FROM weeks w LEFT JOIN sessions s ON s.week_id = w.id
-- WHERE w.cohort_id = (SELECT id FROM cohorts WHERE lower(trim(name)) = 'cohort 1' AND kind = 'program' LIMIT 1)
-- GROUP BY w.week_number, w.title ORDER BY w.week_number;

-- =====================================================================
-- 54. cohort1_assignments_v1.sql: Cohort 1 assignments (18)
-- =====================================================================
-- Cohort 1: the practical assignments, one set for every week of the 12-week plan.
--
-- Run this AFTER the timetable file (cohort1_timetable_ALL.sql), because it adds each assignment to its week by week number.
-- Every assignment is practical, asks for evidence (numbers, quotes, a link), and builds one part of the pitch deck.
-- Safe to run again: an assignment that is already in a week (same title) is skipped, so nothing is doubled.
-- It does NOT remove anything already there, and it does NOT post announcements or send emails.
-- To change the wording afterwards, tell Claude. (Some weeks carry two or three assignments: 18 in all.)

DO $$
DECLARE
  v_cohort UUID;
  v_week UUID;
  r RECORD;
  v_added INT := 0;
BEGIN
  SELECT id INTO v_cohort FROM cohorts WHERE kind = 'program' AND lower(trim(name)) = 'cohort 1' ORDER BY created_at LIMIT 1;
  IF v_cohort IS NULL THEN
    RAISE NOTICE 'No Cohort named Cohort 1 was found, so this block was skipped.'; RETURN;
  END IF;

  FOR r IN SELECT * FROM (VALUES

    (1, 'Founder agreement draft', 'Team', $b$Week 1 is about the team. Write a first draft of your founder agreement. Do this even if you are building alone: write it for the co-founder you would want.

Cover each of these, in a sentence or two with your reasoning:
1. Who does what: each founder's role, and who has the final say on each area.
2. Equity: the split between founders and why it is fair. Add vesting (the usual is 4 years with a 1-year cliff).
3. Time and money: hours per week each founder commits, and whether anyone is full time.
4. Decisions: how you decide, and what you do when you disagree and are stuck.
5. Leaving: what happens to a founder's shares if they leave in month 3, month 12 or year 3.
6. Ownership of work: everything built for the company belongs to the company.
7. Conflict: how you will raise a problem with each other early, before it turns into a fight.

If you have co-founders: every founder reads it and says what they would change. Hand in the draft and one line from each founder on what they disagree with.
If you are solo: write it as if you had a co-founder, and say what kind of person you are looking for and why.

YC standard: the agreement is boring and clear, and it is written now, while everyone is still friends.$b$),

    (1, 'Founder fit sheet: strengths, weaknesses and how you complement each other', 'Team', $b$This feeds the shared sheet that everyone in the cohort can see, so founders can find the missing piece in their team.

Fill in the shared founder sheet (the link is posted in the cohort group) and paste the same answers here:
1. Your three strongest skills (for example building the product, selling, operations, design, money, research).
2. Your three real weaknesses, the things you avoid or are not good at yet.
3. How you work: fast or careful, alone or with people, what you do when stuck.
4. The hours per week you can give, and the next 6 months of your life in one line.
5. The person who would complete you: what skills they need, and what kind of person they are.
6. If you already have co-founders: for each one, what they are better at than you, and what you are better at than them.

Be honest. A weakness you hide now becomes the thing that breaks the company in year two.$b$),

    (2, 'Who your customers are: the 15% you want to win each year', 'Problem', $b$Before you test the problem, get specific about who has it.

1. Write the customer in one sentence: who they are, where they are, and what they do today about the problem.
2. How many of them are there (people or businesses) in your starting area? Say where the number comes from.
3. Take 15% of that number. That is the share of them you are aiming to win each year. Write the number.
4. Who is in that first 15%: the people most pained by the problem, who will switch first. Describe them clearly enough that you could go and find them tomorrow.
5. Name 10 real people or businesses that fit. These are your first interviews.

If your answer is "everyone", it is wrong. Narrow it until you can name them.$b$),

    (2, 'Problem validation: talk to real people (The Mom Test)', 'Problem', $b$Prove the problem is real and painful. Use the Mom Test rules: ask about their life, not your idea. Ask about the past, not the future ("tell me about the last time"). Never pitch. Listen more than you talk.

Do at least 10 conversations, in person or on a call, or send a Google Form to at least 25 people and talk to 5 of the people who reply. Speak to the customer and also to people around them: the person who pays, the person who tried and quit, someone who lost money or time to the problem. Their view is different from the customer's, and you need both.

Hand in:
1. A link to your Google Form (or your call notes) and the number of people you reached.
2. The 3 strongest things people said, word for word.
3. How many of them already do something about the problem today, and what they spend (money or time).
4. The most surprising thing you learned, and what you were wrong about.
5. How deep it goes: on a scale of 1 to 5, how much does it hurt, and how do you know?
6. Your problem statement, rewritten using only what you learned. If the evidence says the problem is weak, say so and say what you will do about it.

YC standard: "I talked to 10 people and 7 are paying for a bad fix" is evidence. "People said it was a good idea" is not.$b$),

    (3, 'Solution validation: build the smallest version and beta test it', 'Solution', $b$Build the smallest thing that solves the core of the problem: a clickable prototype, a landing page, a concierge version where you do it by hand, or a working demo. Do not build everything. Build what you can put in front of people this week.

Get at least 5 real people (not your friends who will be polite) to use it while you watch. Do not explain it to them. Write down where they get stuck.

Hand in:
1. A link to what you built, and how many people tested it.
2. What they did: how many finished the main task, how many came back or asked for more.
3. The top 3 complaints or points of confusion, and what you will change.
4. Ask each tester: "How would you feel if you could no longer use this?" Count how many say "very disappointed". Anything under about 40% means it is not there yet.
5. A commitment ask: did anyone pay, pre-order, join a waitlist with their real details, or introduce you to someone? Count each.
6. The one thing you will change before next week, and why.

YC standard: ship something ugly, watch people use it, and change it quickly.$b$),

    (4, 'Market size: TAM, SAM and SOM', 'Market', $b$Show how big the market is and where you sit in it. Use the method from the class notes. Show your working, not just the answer.

1. TAM (total market): everyone who could use something like yours. 2. SAM (serviceable market): the part you can actually reach with your product, place and price. 3. SOM (what you can win): the share you can realistically win in the next 1 to 3 years.

Do it two ways and compare:
- Top-down: start from a published market number and narrow it down. Name the source.
- Bottom-up: number of customers you can reach x what each one pays per year.

Hand in:
1. TAM, SAM and SOM in naira (and dollars if you use them) and the sums behind each.
2. A line showing where your startup sits, and why you start in that spot.
3. Your 3 weakest assumptions, and how you will check each one.
4. Does the market get big enough for an investor to care? Say yes or no and why.

YC standard: a believable small number built from real data beats a huge number copied from a report.$b$),

    (4, 'Competitor metrics', 'Market', $b$Make a simple table of at least 5 competitors. Include direct competitors (same thing), indirect competitors (a different way of solving the same problem), and the thing people do now instead (a spreadsheet, a friend, doing nothing).

For each one, find the real numbers you can: what they charge, how many users or customers they have, how long they have existed, how much they raised, what people complain about in reviews.

Hand in:
1. The table (a link to a sheet is fine).
2. The one thing each competitor does better than you, honestly.
3. The one thing you do that they cannot or will not do.
4. The competitor most likely to kill you, and how you would respond.

YC standard: a founder who says "we have no competitors" has not looked hard enough.$b$),

    (4, 'Business model and your first customers', 'Business model', $b$From the business model class: decide how you make money and who pays first.

1. How the money comes in: price, how often it is paid, who pays (the user or someone else).
2. Why this price: what you tested it against (the competitors' prices, what interviewees said they pay today).
3. Your first 10 paying customers: names, why each one, and how you will reach each.
4. The one early sign that you have product-market fit, and the number you will watch to know.

Reach out to at least 3 of the 10 this week and say what happened.$b$),

    (5, 'Financial model', 'Traction and economics', $b$Build your financial model in a spreadsheet and hand in the link. Keep every assumption in one place so a change updates everything.

Include:
1. Price and what it costs you to serve one customer (so your gross margin).
2. CAC (what it costs to win one customer) and LTV (what one customer is worth over their life). Show LTV divided by CAC and the months to pay back your CAC.
3. Monthly costs: team, tools, marketing, everything. Your burn rate and runway, based on the money you have or plan to raise.
4. A 12-month forecast with month-by-month customers and revenue, with a bad case and a good case.
5. A short note of your 5 riskiest assumptions and how you will test each.

YC standard: you know your numbers. An investor who asks "what is your CAC?" gets a number, not a guess.$b$),

    (5, 'Holiday task: first paying users and 10 customer conversations (due Fri 8 Jan)', 'Traction and economics', $b$From 23 December to 8 January: use the break to get real. Hand in by Friday 8 January.

1. Talk to at least 10 real potential customers about paying for your solution. Write what each said.
2. Try to get paid. Pre-orders, a first sale, a signed letter of intent, a deposit: all count. Count how many people actually paid or committed in writing, and how much.
3. Put your real numbers into the financial model from this week and say what changed.
4. What you tried that did not work, and what you will do differently.

The target is paying users, not praise. Even one person who pays is worth more than ten who say they like it.$b$),

    (6, 'Investor feedback: update your model', 'Traction and economics', $b$After the investor's review of your models at the Saturday webinar:
1. The 3 most important things they said about your numbers.
2. What you agree with, and what you disagree with and why.
3. Your updated model (link) with every change marked.
4. How the changes affect your CAC, margin, runway and forecast.$b$),

    (7, 'Your moat: why you win and keep winning', 'Market', $b$Following the "what's your moat" webinar:
1. Write your moat in one sentence. What is hard for someone else to copy: network effects, switching costs, data, brand, cost advantage, exclusive access, speed, something else?
2. The evidence you have today that it is real (a number, a customer, a contract), not just a plan.
3. A competitor with 10 times your money starts tomorrow: what happens, and why do you still win?
4. How the moat gets stronger every month you operate.$b$),

    (8, 'Cap table and raise plan', 'The ask', $b$From the fundraising and "when to raise" classes:
1. Your cap table today: who owns what, including any option pool.
2. How much you want to raise, and why that amount: the months of runway it buys and the milestones it gets you to.
3. What you will use the money for, in percentages.
4. A SAFE or priced round: which one, with what valuation cap or valuation, and the cap table after the raise showing dilution.
5. Whether now is the right time to raise at all. If not, what you must show first.$b$),

    (8, 'Legal basics checklist', 'Team', $b$Tick off what is done and say when the rest will be:
1. Is your company registered (CAC)? Name and number, or the date you will do it.
2. Is your founder agreement signed by every founder, with vesting?
3. Do founders and anyone who built anything assign their work to the company in writing?
4. Do you have the names and basics of your tax and bank setup?
5. The one legal risk that worries you most and what you will do about it.$b$),

    (9, 'Traction update: show your progress', 'Traction and economics', $b$Prepare to show the cohort what you have done, in 2 minutes.

Hand in:
1. Three numbers that show progress (users, revenue, paying customers, sign-ups, whatever matters most for you), each with last month and this month.
2. What you did this month to move them, and which single thing worked best.
3. What failed, and what you learned.
4. Your goal for the next 2 weeks, as a number.

YC standard: growth is what counts. A small number that doubles every month beats a big number that is flat.$b$),

    (10, 'Pitch deck v1: 10 slides', 'The ask', $b$Build your first full pitch deck, with one slide for each:
1. Title and one-line description.
2. Problem, with the evidence from your interviews.
3. Solution and how it works.
4. Why now.
5. Market size (TAM, SAM, SOM).
6. Competition and your difference.
7. Business model and unit economics.
8. Traction, with your real numbers.
9. Team: why you are the right people.
10. The ask: how much, and what it gets you to.

Use big text, one idea a slide, and your own numbers. Hand in a link to the deck.$b$),

    (11, 'Final deck and 3-minute pitch video', 'The ask', $b$Selection day: the best 10 pitch to a panel of 4 investors and 1 founder.
1. Your final deck, improved from the teardown feedback (link).
2. A video of you giving the pitch in under 3 minutes (link). One take is fine; clear sound matters more than polish.
3. A one-paragraph summary of your startup for the panel.$b$),

    (12, 'Rehearsal: investor questions and your answers', 'The ask', $b$Before the Grand Pitch:
1. Write the 10 hardest questions an investor could ask you about your startup, and your answer to each in two sentences.
2. What you changed in the pitch after rehearsal, and why.
3. Your final deck (link), and the number you want everyone to remember.$b$)

  ) AS a(week_no, title, section, brief) LOOP
    SELECT id INTO v_week FROM weeks WHERE cohort_id = v_cohort AND week_number = r.week_no;
    IF v_week IS NULL THEN
      RAISE NOTICE 'Week % was not found in Cohort 1, so "%" was skipped. Run the timetable file first.', r.week_no, r.title;
      CONTINUE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM assignments WHERE week_id = v_week AND title = r.title) THEN
      INSERT INTO assignments (week_id, title, brief, pitch_section) VALUES (v_week, r.title, r.brief, r.section);
      v_added := v_added + 1;
    END IF;
  END LOOP;
  RAISE NOTICE 'Added % assignments to Cohort 1.', v_added;
END $$;

-- Check afterwards (expect 18 rows):
-- SELECT w.week_number, a.title, a.pitch_section
-- FROM assignments a JOIN weeks w ON w.id = a.week_id
-- WHERE w.cohort_id = (SELECT id FROM cohorts WHERE lower(trim(name)) = 'cohort 1' AND kind = 'program' LIMIT 1)
-- ORDER BY w.week_number, a.created_at;

-- =====================================================================
-- 55. remove_speaker_names_v1.sql: Take speaker names out of session titles
-- =====================================================================
-- Takes the speaker names out of the session titles for now (for example "..., with Dolapo Oni" becomes "...").
-- Only touches sessions whose title contains ", with ". Safe to run again. Nothing else changes.
-- To put a name back later, use Edit on that session in Weekly plan & sessions.
UPDATE sessions
   SET title = regexp_replace(title, ',\s*with\s+.*$', '')
 WHERE title ~ ',\s*with\s+';

-- Check afterwards (should return no rows):
-- SELECT title FROM sessions WHERE title ~ ',\s*with\s+';

-- =====================================================================
-- 56. rls_v1.sql: Security: close Supabase public API
-- =====================================================================
-- Row-level security: close Supabase's public web API (PostgREST) to your tables.
-- Safe to re-run. The hub is NOT affected: it talks to the database directly as the "postgres"
-- role, which is exempt from row-level security. Only the separate public Supabase REST API,
-- which the hub never uses, is switched off for these tables (no policies = no access).
--
-- CHECK FIRST (run this on its own; it must say "true"):
--     SELECT rolname, rolbypassrls FROM pg_roles WHERE rolname = current_user;
-- If it says false, STOP: tell me, because enabling this would block the hub.
--
-- AFTER RUNNING: open the hub and the admin panel, sign in and click around. If anything
-- is wrong, undo it by running the "UNDO" block at the bottom.

DO $$
DECLARE t record;
BEGIN
  IF NOT (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) THEN
    RAISE EXCEPTION 'Stopped: this database role is not exempt from row-level security, so enabling it could block the hub. Nothing was changed.';
  END IF;
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- UNDO (only if needed):
-- DO $$ DECLARE t record; BEGIN
--   FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
--     EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', t.tablename);
--   END LOOP; END $$;


-- =====================================================================
-- 57. score_adjustments_v1.sql: Cohort leaderboard: points an admin awards by hand
-- =====================================================================
-- Cohort leaderboard v1: points an admin awards by hand (for example for pitching 3 minutes at a session, doing the
-- weekly 20-minute strategy session, or a bonus or penalty), with a reason. Safe to run again.
-- Until it runs, the Cohort leaderboard still works from sessions, assignments, check-ins and the Builder Log;
-- the "Add points" box just says it is not switched on yet.

CREATE TABLE IF NOT EXISTS score_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(12) NOT NULL DEFAULT 'bonus',          -- pitch | strategy | bonus | penalty
  points INTEGER NOT NULL,                            -- can be negative
  reason VARCHAR(200),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_score_adjustments_cohort ON score_adjustments (cohort_id, user_id);


-- =====================================================================
-- 58. week_notes_v1.sql: private notes for each weekly session (admin only)
-- =====================================================================
-- Weekly session notes v1: a private place for the team to jot down everything about each week (who pitched, what was
-- said, decisions, follow-ups). Admin only: members never see it. Safe to run again.
-- Until it runs, the Notes box in the admin Weekly plan says it is not switched on yet.

CREATE TABLE IF NOT EXISTS week_notes (
  week_id UUID PRIMARY KEY REFERENCES weeks(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- =====================================================================
-- 59. member_week_notes_v1.sql: private notes, strategy tick and pitch / Q&A scoring cards for each person each week (admin only)
-- =====================================================================
-- Member notes v1: a private note about each person for each weekly session (how they pitched, how they did, what to
-- follow up), a tick for "strategy session done", and a scoring card for the pitch and for Q&A (four criteria each, scored
-- 1 to 5) for every person from week 2. The leaderboard counts the ticks and the cards. Admin only: members never see
-- the notes or the cards. Safe to run again.
-- Until it runs, the Member notes page says it is not switched on yet.

CREATE TABLE IF NOT EXISTS member_week_notes (
  week_id UUID NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  strategy_done BOOLEAN NOT NULL DEFAULT FALSE,
  pitched BOOLEAN NOT NULL DEFAULT FALSE,
  pitch_card JSONB,                     -- four scores of 1 to 5, in the order of the pitch criteria
  qa_card JSONB,                        -- four scores of 1 to 5, in the order of the Q&A criteria
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (week_id, user_id)
);
ALTER TABLE member_week_notes ADD COLUMN IF NOT EXISTS strategy_done BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE member_week_notes ADD COLUMN IF NOT EXISTS pitched BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE member_week_notes ADD COLUMN IF NOT EXISTS pitch_card JSONB;
ALTER TABLE member_week_notes ADD COLUMN IF NOT EXISTS qa_card JSONB;
CREATE INDEX IF NOT EXISTS idx_member_week_notes_user ON member_week_notes (user_id);


-- =====================================================================
-- 60. member_days_v1.sql: the days each member opened the hub (the day streak), filled in from past activity
-- =====================================================================
-- Day streak v1: a streak is the number of days in a row a member opened the hub. This table remembers each day a member
-- opened it (one row per member per day, Lagos date). Safe to run again.
--
-- It also fills in the past: any day a member did something in the hub (wrote a Builder Log entry, finished a video, checked
-- in, handed in work, posted, and so on) is a day they opened it, so those days are added. That keeps old streaks.
-- Until this runs, streaks fall back to counting those same actions, so nothing shows as 0 in the meantime.

CREATE TABLE IF NOT EXISTS member_days (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  PRIMARY KEY (user_id, day)
);

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('builder_log_entries', 'user_id', 'created_at'), ('learn_completions', 'user_id', 'created_at'),
    ('attendance', 'user_id', 'checked_in_at'), ('submissions', 'submitted_by', 'created_at'),
    ('resource_progress', 'user_id', 'completed_at'), ('weekly_checkins', 'user_id', 'created_at'),
    ('forum_messages', 'sender_id', 'created_at'), ('users', 'id', 'last_seen_at')
  ) AS s(t, u, c) LOOP
    IF to_regclass('public.' || r.t) IS NOT NULL
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = r.t AND column_name = r.c) THEN
      EXECUTE format(
        'INSERT INTO member_days (user_id, day) SELECT DISTINCT %I, ((%I AT TIME ZONE ''UTC'') AT TIME ZONE ''Africa/Lagos'')::date FROM %I WHERE %I IS NOT NULL AND %I IN (SELECT id FROM users) ON CONFLICT DO NOTHING',
        r.u, r.c, r.t, r.c, r.u);
    END IF;
  END LOOP;
END $$;

-- 61. community_merge_v1.sql: the Community + Club merge (who was moved, and each member's choice to show on the Club leaderboard)
CREATE TABLE IF NOT EXISTS community_merge_log (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  chapter_id UUID,
  previous_role VARCHAR(30),
  made_membership BOOLEAN NOT NULL DEFAULT false,
  moved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  moved_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leaderboard_optin (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  opted_in BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Done. Quick check:
SELECT 'users' AS what, count(*)::int AS n FROM users
UNION ALL SELECT 'cohorts', count(*)::int FROM cohorts
UNION ALL SELECT 'learn modules', count(*)::int FROM learn_modules
UNION ALL SELECT 'resources', count(*)::int FROM resources
UNION ALL SELECT 'opportunities', count(*)::int FROM opportunities
UNION ALL SELECT 'tools', count(*)::int FROM tools;
-- Submission versions v1: every earlier version of a hand-in. A member can hand in a new version as many times as they
-- like; the submissions row holds the latest, and each version it replaces is kept here so the team can look back.
-- Safe to run again. Until it runs, resubmitting still works but earlier versions are not kept.

CREATE TABLE IF NOT EXISTS submission_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  content TEXT,
  file_url TEXT,
  status VARCHAR(30),
  handed_in_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS submission_versions_submission_idx ON submission_versions (submission_id, created_at);
-- Sessions registration v1: a registration link (for example a Luma event page) for a session or event, so members
-- and guests can register. Shown as a Register button on Events & sessions. Safe to run again.

ALTER TABLE sessions ADD COLUMN IF NOT EXISTS registration_url TEXT;


-- =====================================================================
-- buddies_v1.sql
-- =====================================================================
-- Accountability buddies: two members paired to keep each other on track.
-- Opt-in lives on profiles; the pairing itself is one row for the pair.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS buddy_optin boolean;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS buddy_paired_at timestamptz;

CREATE TABLE IF NOT EXISTS accountability_buddies (
  id UUID PRIMARY KEY,
  a_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  b_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active',        -- active | ended
  nudged_at TIMESTAMPTZ,                        -- last nudge (one per day per pair)
  ended_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One active pair per member, from either side.
CREATE UNIQUE INDEX IF NOT EXISTS buddy_active_a ON accountability_buddies (a_id) WHERE status = 'active';
CREATE UNIQUE INDEX IF NOT EXISTS buddy_active_b ON accountability_buddies (b_id) WHERE status = 'active';
-- Never the same two people twice at once.
CREATE UNIQUE INDEX IF NOT EXISTS buddy_pair_unique
  ON accountability_buddies (LEAST(a_id, b_id), GREATEST(a_id, b_id)) WHERE status = 'active';


-- =====================================================================
-- matches_v1.sql
-- =====================================================================
-- Co-builder matching (Member Connections & Co-Founder Matching):
-- the engine's suggestions, and each member's opt-in for match emails.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS match_emails boolean;

CREATE TABLE IF NOT EXISTS match_suggestions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  peer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  reasons TEXT[] NOT NULL DEFAULT '{}',
  shown_at TIMESTAMPTZ,
  emailed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One suggestion per pair, so re-running the engine never spams a member.
CREATE UNIQUE INDEX IF NOT EXISTS match_suggestions_pair
  ON match_suggestions (user_id, peer_id);
CREATE INDEX IF NOT EXISTS match_suggestions_fresh
  ON match_suggestions (user_id, created_at DESC);
