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
