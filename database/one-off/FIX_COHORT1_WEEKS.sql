DO $$
DECLARE
  v_cohort UUID; v_chapter UUID;
  r RECORD; k UUID; wk UUID; n INT := 0;
  wk_ids UUID[];
BEGIN
  SELECT id, chapter_id INTO v_cohort, v_chapter FROM cohorts WHERE kind = 'program' AND lower(trim(name)) = 'cohort 1' ORDER BY created_at LIMIT 1;
  IF v_cohort IS NULL THEN RAISE EXCEPTION 'No Cohort named Cohort 1 was found. Nothing was changed.'; END IF;

  -- 0. A safety copy of everything we are about to touch (only made once).
  EXECUTE 'CREATE SCHEMA IF NOT EXISTS fix_weeks_backup';
  IF to_regclass('fix_weeks_backup.weeks') IS NULL THEN
    CREATE TABLE fix_weeks_backup.weeks AS SELECT * FROM weeks WHERE cohort_id = v_cohort;
    CREATE TABLE fix_weeks_backup.sessions AS SELECT * FROM sessions WHERE cohort_id = v_cohort OR week_id IN (SELECT id FROM weeks WHERE cohort_id = v_cohort);
    CREATE TABLE fix_weeks_backup.assignments AS SELECT * FROM assignments WHERE week_id IN (SELECT id FROM weeks WHERE cohort_id = v_cohort);
    IF to_regclass('public.week_resources') IS NOT NULL THEN
      CREATE TABLE fix_weeks_backup.week_resources AS SELECT * FROM week_resources WHERE week_id IN (SELECT id FROM weeks WHERE cohort_id = v_cohort);
    END IF;
  END IF;

  -- 1. The 12 weeks, with the right names. An existing week keeps its number; a missing one is added.
  FOR r IN SELECT * FROM (VALUES
    (1,  'Kickoff: fundamentals, team and co-builders',                       'masterclass'),
    (2,  'Problem breakdown and validation',                                  'masterclass'),
    (3,  'Solution validation and MVP',                                       'masterclass'),
    (4,  'Market sizing, competition and business model',                     'masterclass'),
    (5,  'Unit economics and financial modelling',                            'masterclass'),
    (6,  'Unit economics: an investor reviews your models',                   'webinar'),
    (7,  'What''s your moat? How investors read a market',                    'webinar'),
    (8,  'Fundraising 101: SAFEs, caps, cap tables, and when to raise',       'masterclass'),
    (9,  'Traction week: founders show their progress',                       'masterclass'),
    (10, 'Storytelling and pitch prep: live deck teardown',                   'webinar'),
    (11, 'Selection: best 10 pitch to a panel of 4 investors and 1 founder',  'grand_pitch'),
    (12, 'Rehearsal and the Grand Pitch, Venture Built Summit',               'grand_pitch')
  ) AS m(num, title, format) LOOP
    UPDATE weeks SET title = r.title, format = r.format WHERE cohort_id = v_cohort AND week_number = r.num;
    IF NOT FOUND THEN INSERT INTO weeks (cohort_id, week_number, title, format) VALUES (v_cohort, r.num, r.title, r.format); END IF;
  END LOOP;

  -- 2. Every class goes in the week for its date (Lagos time).
  FOR r IN SELECT * FROM (VALUES
    ('2026-11-27',1),('2026-12-04',2),('2026-12-11',3),('2026-12-12',3),('2026-12-18',4),('2026-12-19',4),('2026-12-22',5),
    ('2027-01-09',6),('2027-01-16',7),('2027-01-22',8),('2027-01-23',8),('2027-01-30',9),('2027-02-06',10),('2027-02-13',11),('2027-02-19',12),('2027-02-20',12)
  ) AS d(day, num) LOOP
    SELECT id INTO wk FROM weeks WHERE cohort_id = v_cohort AND week_number = r.num;
    UPDATE sessions SET week_id = wk
     WHERE (cohort_id = v_cohort OR week_id IN (SELECT id FROM weeks WHERE cohort_id = v_cohort))
       AND ((starts_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Lagos')::date = r.day::date) AND week_id IS DISTINCT FROM wk;
  END LOOP;

  -- 3. Every assignment goes in its week, found by its title.
  FOR r IN SELECT * FROM (VALUES
    (1,'Founder agreement draft'),(1,'Founder fit sheet: strengths, weaknesses and how you complement each other'),
    (2,'Who your customers are: the 15% you want to win each year'),(2,'Problem validation: talk to real people (The Mom Test)'),
    (3,'Solution validation: build the smallest version and beta test it'),
    (4,'Market size: TAM, SAM and SOM'),(4,'Competitor metrics'),(4,'Business model and your first customers'),
    (5,'Financial model'),(5,'Holiday task: first paying users and 10 customer conversations (due Fri 8 Jan)'),
    (6,'Investor feedback: update your model'),(7,'Your moat: why you win and keep winning'),
    (8,'Cap table and raise plan'),(8,'Legal basics checklist'),(9,'Traction update: show your progress'),
    (10,'Pitch deck v1: 10 slides'),(11,'Final deck and 3-minute pitch video'),(12,'Rehearsal: investor questions and your answers')
  ) AS a(num, title) LOOP
    SELECT id INTO wk FROM weeks WHERE cohort_id = v_cohort AND week_number = r.num;
    UPDATE assignments SET week_id = wk WHERE title = r.title AND week_id IN (SELECT id FROM weeks WHERE cohort_id = v_cohort) AND week_id <> wk;
  END LOOP;

  -- 4. The same assignment twice: keep the one with the most hand-ins, move the hand-ins across, remove the copy.
  FOR r IN SELECT title FROM assignments WHERE week_id IN (SELECT id FROM weeks WHERE cohort_id = v_cohort) GROUP BY title HAVING count(*) > 1 LOOP
    SELECT a.id INTO k FROM assignments a WHERE a.title = r.title AND a.week_id IN (SELECT id FROM weeks WHERE cohort_id = v_cohort)
     ORDER BY (SELECT count(*) FROM submissions s WHERE s.assignment_id = a.id) DESC, a.created_at ASC LIMIT 1;
    UPDATE submissions SET assignment_id = k WHERE assignment_id IN (SELECT id FROM assignments WHERE title = r.title AND id <> k AND week_id IN (SELECT id FROM weeks WHERE cohort_id = v_cohort));
    DELETE FROM assignments WHERE title = r.title AND id <> k AND week_id IN (SELECT id FROM weeks WHERE cohort_id = v_cohort);
    n := n + 1;
  END LOOP;

  -- 5. Weeks numbered above 12 (left over from the earlier runs): move anything still in them, then remove them.
  FOR r IN SELECT * FROM (VALUES (13,10),(14,11),(15,12),(99,12)) AS o(old_n, new_n) LOOP
    SELECT id INTO k FROM weeks WHERE cohort_id = v_cohort AND week_number = r.old_n;
    SELECT id INTO wk FROM weeks WHERE cohort_id = v_cohort AND week_number = r.new_n;
    IF k IS NULL THEN CONTINUE; END IF;
    UPDATE sessions SET week_id = wk WHERE week_id = k;
    UPDATE assignments SET week_id = wk WHERE week_id = k;
    IF to_regclass('public.week_resources') IS NOT NULL THEN
      INSERT INTO week_resources (week_id, resource_id, position, added_by) SELECT wk, resource_id, position + 50, added_by FROM week_resources WHERE week_id = k ON CONFLICT DO NOTHING;
    END IF;
    DELETE FROM weeks WHERE id = k;
  END LOOP;
  RAISE NOTICE 'Done. % duplicate assignment title(s) merged.', n;
END $$;

SELECT w.week_number, w.title,
       (SELECT count(*) FROM sessions s WHERE s.week_id = w.id) AS sessions,
       (SELECT count(*) FROM assignments a WHERE a.week_id = w.id) AS assignments
FROM weeks w WHERE w.cohort_id = (SELECT id FROM cohorts WHERE kind = 'program' AND lower(trim(name)) = 'cohort 1' LIMIT 1)
ORDER BY w.week_number;
