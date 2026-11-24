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
