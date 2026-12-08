-- Fold "My Venture" into Projects. Run AFTER projects_v1.sql. Safe to re-run.
--
-- Each existing venture becomes a project owned by its first member, with
-- the same team and roles, flagged as that cohort's program venture.
-- The old ventures / venture_members tables are left untouched as a backup.

BEGIN;

ALTER TABLE projects ADD COLUMN IF NOT EXISTS program_cohort_id UUID REFERENCES cohorts(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS legacy_venture_id UUID UNIQUE;

INSERT INTO projects (owner_id, name, summary, building, stage, program_cohort_id, legacy_venture_id, created_at, updated_at)
SELECT first_member.user_id,
       v.name,
       LEFT(v.tagline, 200),
       v.description,
       CASE v.stage WHEN 'idea' THEN 'idea' WHEN 'validating' THEN 'testing'
                    WHEN 'building' THEN 'prototype' WHEN 'has_users' THEN 'product' ELSE 'exploring' END,
       v.cohort_id,
       v.id,
       v.created_at,
       NOW()
FROM ventures v
JOIN LATERAL (
  SELECT vm.user_id FROM venture_members vm WHERE vm.venture_id = v.id ORDER BY vm.created_at ASC LIMIT 1
) first_member ON true
WHERE NOT EXISTS (SELECT 1 FROM projects p WHERE p.legacy_venture_id = v.id);

INSERT INTO project_members (project_id, user_id, role, added_at)
SELECT p.id, vm.user_id, COALESCE(vm.role, 'Founder'), vm.created_at
FROM projects p
JOIN venture_members vm ON vm.venture_id = p.legacy_venture_id
ON CONFLICT (project_id, user_id) DO NOTHING;

COMMIT;
