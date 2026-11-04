-- =====================================================================
-- CLEAN START, PART B (optional): clear test content that admins posted.
-- Run Part A first. This permanently deletes data on your live database.
-- =====================================================================
-- It DELETES: all announcements, all opportunities, problems that an admin posted (the 7
--   original researched problems are kept), and Community rooms an admin created (the 4
--   starter rooms are kept). Everything is copied to reset_backup_20261104 first.
-- It KEEPS: chapters, cohorts, curriculum, weeks, sessions, resources, learn modules, pods.
-- Runs as one transaction: if anything fails, nothing changes.
-- =====================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS reset_backup_20261104;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['announcements','opportunities','problems','forum_rooms'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('CREATE TABLE IF NOT EXISTS reset_backup_20261104.%I AS SELECT * FROM public.%I', t, t);
    END IF;
  END LOOP;
END $$;

DO $$
BEGIN
  IF to_regclass('public.announcements') IS NOT NULL THEN DELETE FROM announcements; END IF;
  IF to_regclass('public.opportunities')  IS NOT NULL THEN DELETE FROM opportunities; END IF;
  -- Problems and rooms: only ones an admin created. The seeded ones were created without an author.
  IF to_regclass('public.problems') IS NOT NULL THEN
    DELETE FROM problems WHERE title NOT IN (
      'Financial Exclusion Still Locks Out a Quarter of Adults', 'MSMEs Can''t Get Credit', 'Post-Harvest Losses Erase Farmer Income',
      'Rural Healthcare Access Lags Far Behind Urban', 'Nigeria Has One of the World''s Largest Out-of-School Populations',
      'Last-Mile Delivery Runs on an Unverified, Informal Network', 'Grid Power Is Unreliable Even Where It Reaches');
  END IF;
  IF to_regclass('public.forum_rooms') IS NOT NULL THEN
    DELETE FROM forum_rooms WHERE NOT (chapter_id IS NULL AND name IN ('General', 'Introductions', 'Find a co-builder', 'Ask for help'));
  END IF;
END $$;

COMMIT;

SELECT 'announcements' AS what, count(*)::int AS n FROM announcements
UNION ALL SELECT 'opportunities', count(*)::int FROM opportunities
UNION ALL SELECT 'problems (should be 7)', count(*)::int FROM problems
UNION ALL SELECT 'Community rooms (should be 4)', count(*)::int FROM forum_rooms;
