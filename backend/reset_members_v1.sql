-- !!! DANGER: THIS DELETES EVERY MEMBER ACCOUNT. NEVER RUN IT ON A HUB WITH REAL MEMBERS. !!!
-- (Deleting accounts also removes the checklist answers, check-ins and other things tied to them.)
-- =====================================================================
-- CLEAN START, PART A: remove every member account and everything people did.
-- =====================================================================
-- READ THIS FIRST. This permanently deletes data on your live database.
--
-- It DELETES: every user account except the admin account(s) you name below, and all
--   profiles, memberships, connections, chats and DMs, Community posts, projects, problem
--   interests, My Journey entries, learning progress, attendance, RSVPs, submissions and
--   reviews, reports, blocks, privacy and notification settings, and reset/confirm links.
-- It KEEPS: the admin account(s) you name, plus the structure and content: universities,
--   chapters, cohorts, the curriculum, weeks, sessions, assignments, resources, learn modules,
--   pods (the groups themselves), Community rooms, Problems to Solve, Opportunities, and
--   announcements. (Part B can clear those admin-posted items too.)
-- It does NOT touch the marketing-site tables (club_applications, applications, partner
--   inquiries, grants and so on). Those are not hub accounts.
-- It does NOT delete uploaded files (photos, PDFs). Remove them in Vercel under
--   Storage, your Blob store, Manage Blobs.
--
-- BEFORE YOU RUN IT
--   1. Create your own real admin account: sign up on the hub with your real email, then run
--        UPDATE users SET role = 'super_admin' WHERE lower(email) = lower('YOUR-EMAIL');
--      and sign out and in again to check the admin panel opens.
--   2. Put that email below (replace REPLACE-ME@example.com). The script refuses to run if the
--      email isn't an admin, or if it is one of the demo accounts from seed_demo.sql.
--   3. It first COPIES every table it will change into a backup area called
--      reset_backup_20261104, so you can recover if something is wrong. That backup holds
--      personal data, so delete it once you're sure:  DROP SCHEMA reset_backup_20261104 CASCADE;
--   4. The whole thing runs as one transaction: if anything fails, nothing is changed.
--
-- The last thing it shows is a table of counts so you can check the result.
-- =====================================================================

BEGIN;

-- Who to keep. Edit this line.
CREATE TEMP TABLE _keep ON COMMIT DROP AS
  SELECT id, email, role FROM users
  WHERE lower(email) = ANY (ARRAY[lower('REPLACE-ME@example.com')]);

DO $$
BEGIN
  IF (SELECT count(*) FROM _keep) = 0 THEN
    RAISE EXCEPTION 'Stopped: no account matches the email you put in the script. Nothing was changed.';
  END IF;
  IF (SELECT count(*) FROM _keep WHERE role IN ('super_admin', 'chapter_admin')) = 0 THEN
    RAISE EXCEPTION 'Stopped: the account you want to keep is not an admin, so you would be locked out. Promote it first (see step 1 at the top). Nothing was changed.';
  END IF;
  IF EXISTS (SELECT 1 FROM _keep WHERE lower(email) IN ('admin@venturebuilt.club', 'student@venturebuilt.club')) THEN
    RAISE EXCEPTION 'Stopped: that is a demo account from seed_demo.sql with a published password. Use your own real admin account instead. Nothing was changed.';
  END IF;
END $$;

-- 1. Back everything up first (skipped if a backup of that table already exists).
CREATE SCHEMA IF NOT EXISTS reset_backup_20261104;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users','profiles','memberships','connections','messages','co_builder_requests','builder_log_entries',
    'learn_completions','attendance','rsvps','event_rsvps','user_progress','submissions','reviews',
    'ventures','venture_members','pitch_entries','pitch_scores','pod_members','spotlights','admin_logs',
    'projects','project_members','cofounder_invites','problem_interests','forum_messages','forum_reads','reports','moderation_log',
    'member_blocks','member_privacy','notification_prefs','password_resets','email_verifications','alumni_profiles',
    'cohort_onboarding','weekly_checkins','weekly_cheers','engagement_emails','cofounder_onboarding','announcement_answers','announcement_emails',
    'lesson_opens','resource_progress','investor_listings','partner_applications','partner_intro_requests','employer_profiles','cohort_invites',
    'cofounder_posts','cofounder_interests','hub_feedback'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('CREATE TABLE IF NOT EXISTS reset_backup_20261104.%I AS SELECT * FROM public.%I', t, t);
    END IF;
  END LOOP;
END $$;

-- 2. Hand any content created by accounts we are about to delete over to the account we keep.
DO $$
DECLARE keep_id uuid := (SELECT id FROM _keep WHERE role IN ('super_admin','chapter_admin') ORDER BY (role = 'super_admin') DESC LIMIT 1);
DECLARE t text; c text;
BEGIN
  FOR t, c IN SELECT * FROM (VALUES ('announcements','author_id'),('events','created_by'),('grants','created_by'),('resources','created_by'),
                                    ('opportunities','posted_by'),('problems','posted_by'),('forum_rooms','created_by')) AS x(t, c)
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('UPDATE public.%I SET %I = $1 WHERE %I IS NOT NULL AND %I NOT IN (SELECT id FROM _keep)', t, c, c, c) USING keep_id;
    END IF;
  END LOOP;
END $$;

-- 3. Clear everything people did (all of it, including the admin's own activity).
DO $$
DECLARE list text;
BEGIN
  SELECT string_agg(format('public.%I', t), ', ') INTO list
  FROM unnest(ARRAY[
    'messages','connections','co_builder_requests','builder_log_entries','learn_completions','attendance','rsvps',
    'event_rsvps','user_progress','reviews','submissions','pitch_scores','pitch_entries','venture_members','ventures',
    'pod_members','spotlights','admin_logs','cofounder_invites','project_members','projects','problem_interests','forum_messages','forum_reads',
    'reports','moderation_log','member_blocks','member_privacy','notification_prefs','password_resets','email_verifications','memberships'
  ]) AS t
  WHERE to_regclass('public.' || t) IS NOT NULL;
  EXECUTE 'TRUNCATE ' || list;
END $$;

-- 4. Remove every account except the one(s) we keep (profiles and the rest follow automatically).
DELETE FROM users WHERE id NOT IN (SELECT id FROM _keep);

-- The kept account starts fresh too: no suspension, no confirm/reset leftovers.
UPDATE users SET suspended_at = NULL, suspended_reason = NULL, suspended_by = NULL
 WHERE id IN (SELECT id FROM _keep) AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'suspended_at');

COMMIT;

-- Check the result: users should equal the number of admin accounts you kept.
SELECT 'users left' AS what, count(*)::int AS n FROM users
UNION ALL SELECT 'profiles left', count(*)::int FROM profiles
UNION ALL SELECT 'connections', count(*)::int FROM connections
UNION ALL SELECT 'direct messages', count(*)::int FROM messages
UNION ALL SELECT 'chapters kept', count(*)::int FROM chapters
UNION ALL SELECT 'cohorts kept', count(*)::int FROM cohorts
UNION ALL SELECT 'learn modules kept', count(*)::int FROM learn_modules;
