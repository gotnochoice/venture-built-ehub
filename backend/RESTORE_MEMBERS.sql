-- =====================================================================
-- RESTORE MEMBERS: only for recovering after the reset script was run by mistake.
-- Copies everyone back from the backup the reset made (schema reset_backup_20261104).
-- Adds rows only. It never deletes or overwrites anything. If the backup is missing
-- or only has the admin, it stops and changes nothing.
-- =====================================================================
DO $$
DECLARE
  t text; cols text; n int; backed_up int;
BEGIN
  IF to_regclass('reset_backup_20261104.users') IS NULL THEN
    RAISE EXCEPTION 'Stopped: the backup was not found. Nothing was changed. Tell Claude.';
  END IF;
  EXECUTE 'SELECT count(*) FROM reset_backup_20261104.users' INTO backed_up;
  IF backed_up < 2 THEN
    RAISE EXCEPTION 'Stopped: the backup only has % user(s). Nothing was changed. Tell Claude.', backed_up;
  END IF;
  RAISE NOTICE 'Backup found with % users. Restoring...', backed_up;
  FOREACH t IN ARRAY ARRAY[
    'users','profiles','memberships','connections','messages','co_builder_requests','builder_log_entries',
    'learn_completions','attendance','rsvps','event_rsvps','user_progress','projects','project_members',
    'cofounder_invites','ventures','venture_members','submissions','reviews','pitch_entries','pitch_scores',
    'pod_members','spotlights','admin_logs','problem_interests','forum_messages','forum_reads','reports',
    'moderation_log','member_blocks','member_privacy','notification_prefs','password_resets','email_verifications','alumni_profiles'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL AND to_regclass('reset_backup_20261104.' || t) IS NOT NULL THEN
      BEGIN
        SELECT string_agg(quote_ident(a.column_name), ', ' ORDER BY a.ordinal_position) INTO cols
          FROM information_schema.columns a
         WHERE a.table_schema = 'public' AND a.table_name = t
           AND a.column_name IN (SELECT b.column_name FROM information_schema.columns b WHERE b.table_schema = 'reset_backup_20261104' AND b.table_name = t);
        EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM reset_backup_20261104.%I ON CONFLICT DO NOTHING', t, cols, cols, t);
        GET DIAGNOSTICS n = ROW_COUNT;
        RAISE NOTICE 'restored % rows into %', n, t;
      EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'COULD NOT restore %: %', t, SQLERRM;
      END;
    END IF;
  END LOOP;
END $$;

SELECT 'users' AS what, count(*)::int AS n FROM users
UNION ALL SELECT 'profiles', count(*)::int FROM profiles
UNION ALL SELECT 'cohort and club memberships', count(*)::int FROM memberships
UNION ALL SELECT 'connections', count(*)::int FROM connections
UNION ALL SELECT 'direct messages', count(*)::int FROM messages;
