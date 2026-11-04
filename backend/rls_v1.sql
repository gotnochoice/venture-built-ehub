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
