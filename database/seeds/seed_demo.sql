-- Demo accounts for trying out the eHub end to end: one admin login
-- and one student login, already admitted into a demo cohort with
-- the 12-week curriculum cloned in. Run this AFTER database/migrations/schema.sql
-- and database/migrations/ehub_schema.sql. Safe to re-run - every insert is
-- guarded, so running it twice won't create duplicates or reset
-- passwords.
--
-- Admin login:   admin@venturebuilt.club   / Admin123!
-- Student login: student@venturebuilt.club / Student123!
-- Change both passwords (or delete these rows) before real members
-- start signing up on the same database.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_university_id UUID;
  v_chapter_id UUID;
  v_cohort_id UUID;
  v_admin_id UUID;
  v_student_id UUID;
BEGIN
  INSERT INTO universities (id, name)
  VALUES (gen_random_uuid(), 'Demo University')
  ON CONFLICT (name) DO NOTHING;
  SELECT id INTO v_university_id FROM universities WHERE name = 'Demo University';

  INSERT INTO chapters (id, university_id, name, slug)
  VALUES (gen_random_uuid(), v_university_id, 'Demo Chapter', 'demo')
  ON CONFLICT (slug) DO NOTHING;
  SELECT id INTO v_chapter_id FROM chapters WHERE slug = 'demo';

  INSERT INTO cohorts (id, chapter_id, name, status)
  SELECT gen_random_uuid(), v_chapter_id, 'Demo Cohort 1', 'running'
  WHERE NOT EXISTS (
    SELECT 1 FROM cohorts WHERE chapter_id = v_chapter_id AND name = 'Demo Cohort 1'
  );
  SELECT id INTO v_cohort_id FROM cohorts WHERE chapter_id = v_chapter_id AND name = 'Demo Cohort 1';

  -- Clone the master curriculum into the demo cohort, same as the
  -- "Clone 12-Week Curriculum" admin button does.
  INSERT INTO weeks (id, cohort_id, week_number, title, format)
  SELECT gen_random_uuid(), v_cohort_id, cw.week_number, cw.title, cw.format
  FROM curriculum_weeks cw
  WHERE NOT EXISTS (SELECT 1 FROM weeks w WHERE w.cohort_id = v_cohort_id);

  -- Admin (super_admin - can manage every chapter, not just this one)
  INSERT INTO users (id, email, password_hash, first_name, last_name, role, chapter_id)
  VALUES (
    gen_random_uuid(), 'admin@venturebuilt.club',
    crypt('Admin123!', gen_salt('bf', 10)),
    'Demo', 'Admin', 'super_admin', v_chapter_id
  )
  ON CONFLICT (email) DO NOTHING;
  SELECT id INTO v_admin_id FROM users WHERE email = 'admin@venturebuilt.club';
  INSERT INTO profiles (id, user_id)
  SELECT gen_random_uuid(), v_admin_id
  WHERE NOT EXISTS (SELECT 1 FROM profiles WHERE user_id = v_admin_id);

  -- Student, pre-admitted into the demo cohort (cohort_member, same
  -- promotion the "Admit a Student" admin action does)
  INSERT INTO users (id, email, password_hash, first_name, last_name, role, chapter_id)
  VALUES (
    gen_random_uuid(), 'student@venturebuilt.club',
    crypt('Student123!', gen_salt('bf', 10)),
    'Demo', 'Student', 'cohort_member', v_chapter_id
  )
  ON CONFLICT (email) DO NOTHING;
  SELECT id INTO v_student_id FROM users WHERE email = 'student@venturebuilt.club';
  INSERT INTO profiles (id, user_id)
  SELECT gen_random_uuid(), v_student_id
  WHERE NOT EXISTS (SELECT 1 FROM profiles WHERE user_id = v_student_id);

  INSERT INTO memberships (id, cohort_id, user_id, status)
  SELECT gen_random_uuid(), v_cohort_id, v_student_id, 'admitted'
  WHERE NOT EXISTS (
    SELECT 1 FROM memberships WHERE cohort_id = v_cohort_id AND user_id = v_student_id
  );
END $$;
