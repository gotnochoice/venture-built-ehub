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
    RAISE EXCEPTION 'No Cohort named "Cohort 1" was found. Nothing was changed.';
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
    (2,  '2026-12-04 17:00', 'Problem breakdown and validation',                                             'masterclass', 'chapter', 'Opolo Hub'),
    (3,  '2026-12-11 17:00', 'Solution validation and MVP',                                                  'masterclass', 'chapter', 'Opolo Hub'),
    (4,  '2026-12-12 11:00', 'Validating the problem, building version one',                                 'webinar',     'network', 'Online'),
    (5,  '2026-12-18 17:00', 'Market sizing, competition and differentiation',                               'masterclass', 'chapter', 'Opolo Hub'),
    (6,  '2026-12-19 11:00', 'Business model, PMF and early customers',                                      'masterclass', 'chapter', 'Opolo Hub'),
    (7,  '2026-12-22 17:00', 'Unit economics and financial modelling',                                       'masterclass', 'chapter', 'Opolo Hub'),
    (8,  '2027-01-09 11:00', 'Unit economics: an investor reviews your models, with Oluwatofunmi Idowu',     'webinar',     'network', 'Online'),
    (9,  '2027-01-16 11:00', 'What''s your moat? How investors read a market, with Dolapo Oni',              'webinar',     'network', 'Online'),
    (10, '2027-01-22 17:00', 'Fundraising 101: SAFEs, caps, cap tables',                                     'masterclass', 'chapter', 'Opolo Hub'),
    (11, '2027-01-23 11:00', 'When to raise and why, plus legal basics, with Anil Atmaramani',               'webinar',     'network', 'Online'),
    (12, '2027-01-30 11:00', 'Traction week: founders show their progress',                                  'masterclass', 'chapter', 'Opolo Hub'),
    (13, '2027-02-06 11:00', 'Storytelling and pitch prep: live deck teardown, with Daniel Chenube',         'webinar',     'network', 'Online'),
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

-- Check afterwards (expect 16 rows, Fridays at 5:00 PM and Saturdays at 11:00 AM Lagos time):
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
    RAISE EXCEPTION 'No Cohort named "Cohort 1" was found. Nothing was changed.';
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
