-- Rename the demo names left from the starter data, so nothing in the hub says "Demo".
-- Only changes names (not ids or links), so every member, cohort and week stays connected.
-- Safe to re-run. Also removes the two demo sign-ins if they still exist.

UPDATE universities SET name = 'Venture Built' WHERE name = 'Demo University';
UPDATE chapters    SET name = 'Venture Built Club' WHERE name = 'Demo Chapter';
UPDATE cohorts     SET name = 'Cohort 1' WHERE name = 'Demo Cohort 1';

DELETE FROM users WHERE lower(email) IN ('admin@venturebuilt.club', 'student@venturebuilt.club');

-- Check: should list nothing that says Demo.
SELECT 'university' AS kind, name FROM universities WHERE name ILIKE '%demo%'
UNION ALL SELECT 'chapter', name FROM chapters WHERE name ILIKE '%demo%'
UNION ALL SELECT 'cohort', name FROM cohorts WHERE name ILIKE '%demo%'
UNION ALL SELECT 'user', email FROM users WHERE email ILIKE '%venturebuilt.club' OR first_name ILIKE 'demo';
