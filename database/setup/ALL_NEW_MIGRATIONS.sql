-- ==============================================================-- Venture Built eHub: ALL new migrations, in the right order.
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Safe to run again later: every step skips what already exists.
-- Needs your original tables (users, chapters, cohorts, messages,
-- connections, profiles, pods...) to already be in place.
--
-- Order: messaging_v1, messaging_v2, profiles_v1, safety_v1, projects_v1,
--        ventures_to_projects_v1, opportunities_v1, forum_v1,
--        notifications_v1, problems_v2, privacy_v1, consent_v1, email_v1, email_v2, cohorts_kind_v1, security_v1
-- =====================================================================


-- ---------------------------------------------------------------
-- messaging_v1.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- messaging_v2.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- profiles_v1.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- safety_v1.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- projects_v1.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- ventures_to_projects_v1.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- opportunities_v1.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- forum_v1.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- notifications_v1.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- problems_v2.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- privacy_v1.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- consent_v1.sql
-- ---------------------------------------------------------------
-- Consent v1: remember when each member accepted the Privacy Notice, and which version.
-- Safe to re-run. Until it runs, sign-up still requires the tick box but nothing is recorded.

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_accepted_at TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_version VARCHAR(20);

COMMIT;


-- ---------------------------------------------------------------
-- email_v1.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- email_v2.sql
-- ---------------------------------------------------------------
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


-- ---------------------------------------------------------------
-- cohorts_kind_v1.sql
-- ---------------------------------------------------------------
-- Cohorts: kind. Safe to re-run; changes nothing if the column already exists (it does on the live site).
-- The hub tells a real Cohort apart from the self-paced Club Track by this column:
--   'program'    a normal Cohort with a schedule
--   'club_track' the Club's self-paced track
-- It was added to the live database by hand at some point and was missing from the repo, so a
-- fresh database built from these files would fail on Club admissions without it.

BEGIN;
ALTER TABLE cohorts ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'program';
COMMIT;



-- ---------------------------------------------------------------
-- security_v1.sql
-- ---------------------------------------------------------------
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

-- ===== social_v1.sql: "I'm following" ticks for our LinkedIn / Instagram =====

BEGIN;

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS follows_linkedin_at TIMESTAMP;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS follows_instagram_at TIMESTAMP;

COMMIT;

-- ===== onboarding_v1.sql: the welcome questions are compulsory =====

BEGIN;

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarded_at TIMESTAMP;

COMMIT;


-- ===== opportunities_seed_v3.sql =====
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
-- "Open to work & volunteering" board v1: members can say they are open to work, volunteering, freelance
-- gigs or internships, plus a short note on what they can do. offering_at remembers WHEN they joined the
-- board so others can be told. Safe to re-run. The hub works without it (the profile section just isn't saved).

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS offering_options TEXT[];
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS offering_note TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS offering_at TIMESTAMP;

-- ===== partners_v1.sql =====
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
-- Hub settings v1: small on/off switches an admin can flip. Safe to re-run.
-- First use: "Leaderboard ranking". Until this runs the leaderboard shows everyone with no ranking.

CREATE TABLE IF NOT EXISTS hub_settings (
  key VARCHAR(60) PRIMARY KEY,
  value JSONB,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL
);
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
-- Volunteer groups v1. Safe to re-run.
-- Lets an admin put each cohort member into a volunteer group (Design & Content, Events & Logistics, ...).
-- Until it runs, members' volunteer answers still save and show; assigning groups says it is not switched on.

ALTER TABLE cohort_onboarding ADD COLUMN IF NOT EXISTS volunteer_group VARCHAR(60);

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

-- Announcements v3: automatic "what's new" updates (new session, assignment, job, opportunity, tool) that show in
-- Announcements and are emailed. An update can be for one cohort only, can link to the right page, and is posted
-- once only (ref). Safe to run again. Needs announce_v2.sql first.

ALTER TABLE announcements ADD COLUMN IF NOT EXISTS kind VARCHAR(20);                 -- announcement | session | assignment | job | opportunity | tool
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS link VARCHAR(300);                -- where the button goes, e.g. /events
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS cohort_id UUID REFERENCES cohorts(id) ON DELETE CASCADE;   -- only this cohort sees and gets it
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS ref VARCHAR(80);                  -- e.g. session:<id>, so the same thing is never announced twice
CREATE UNIQUE INDEX IF NOT EXISTS idx_announcements_ref ON announcements (ref) WHERE ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_announcement_emails_sent ON announcement_emails (sent_at);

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

-- Announcements v4: a question can pop up in front of members when they open the hub (like the checklist),
-- and can be marked "must answer". Safe to run again. Needs announce_v2.sql first.

ALTER TABLE announcements ADD COLUMN IF NOT EXISTS popup BOOLEAN NOT NULL DEFAULT FALSE;           -- show the question as a pop-up until it is answered
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS popup_required BOOLEAN NOT NULL DEFAULT FALSE;  -- the pop-up cannot be skipped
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

-- Co-founder onboarding: the equity step is now a question with three answers instead of a tick box. Safe to run again.
ALTER TABLE cofounder_onboarding ADD COLUMN IF NOT EXISTS equity_talked VARCHAR(12);   -- agreed | discussed | not_yet

-- Club learning path: a lesson can be tagged with a stage (ideation, problem, solution, validation, market, pitching).
-- Finishing the lessons of a stage earns that stage's badge on the member's dashboard. Safe to run again.
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS path_stage VARCHAR(16);
-- Library progress: a member marks a video as watched or a reading as read. Safe to run again.
CREATE TABLE IF NOT EXISTS resource_progress (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource_id UUID NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, resource_id)
);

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
=======

-- Forum v2: users can edit their own messages (within 24 hours, see forum.js edit rule).
-- Adds the marker so the UI can show "edited".

ALTER TABLE forum_messages ADD COLUMN IF NOT EXISTS edited_at timestamptz;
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

-- Learning levels (Learn → Prove → Get rewarded, restored server-side):
-- the placement check result lives on the member's profile, so the level
-- follows the member to any device and can move up with completions.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS learn_level text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS learn_placed_at timestamptz;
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
