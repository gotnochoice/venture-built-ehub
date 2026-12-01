DO $$
DECLARE
  keep_id UUID; demo_ids UUID[]; t text; c text; n int;
BEGIN
  SELECT id INTO keep_id FROM users WHERE lower(email) = 'venturebuiltclub@gmail.com' AND role = 'super_admin';
  IF keep_id IS NULL THEN
    RAISE EXCEPTION 'Stopped: your real admin account (venturebuiltclub@gmail.com, super_admin) was not found. Nothing was changed.';
  END IF;
  SELECT array_agg(id) INTO demo_ids FROM users WHERE lower(email) IN ('admin@venturebuilt.club', 'student@venturebuilt.club');
  IF demo_ids IS NULL THEN RAISE NOTICE 'No demo accounts found. Nothing to do.'; RETURN; END IF;

  -- 1. Anything the demo accounts wrote that should stay (feedback, announcements, posts) now belongs to your real admin account.
  FOR t, c IN SELECT * FROM (VALUES ('reviews','reviewed_by'),('pitch_scores','scored_by'),('announcements','author_id'),('events','created_by'),
                                    ('grants','created_by'),('resources','created_by'),('opportunities','posted_by'),('problems','posted_by'),
                                    ('forum_rooms','created_by'),('score_adjustments','created_by'),('week_notes','updated_by'),('member_week_notes','updated_by')) AS x(t, c)
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('UPDATE public.%I SET %I = $1 WHERE %I = ANY($2)', t, c, c) USING keep_id, demo_ids;
    END IF;
  END LOOP;

  -- 2. The demo student's own hand-ins (and the feedback on them) are test data: remove them.
  IF to_regclass('public.submissions') IS NOT NULL THEN
    DELETE FROM reviews WHERE submission_id IN (SELECT id FROM submissions WHERE submitted_by = ANY(demo_ids));
    DELETE FROM submissions WHERE submitted_by = ANY(demo_ids);
  END IF;

  -- 3. Delete the demo accounts (their profile, memberships and the rest go with them).
  DELETE FROM users WHERE id = ANY(demo_ids);
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'Removed % demo account(s).', n;
END $$;

SELECT email, first_name, role FROM users WHERE role IN ('super_admin', 'chapter_admin') ORDER BY email;
