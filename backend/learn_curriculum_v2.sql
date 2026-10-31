-- Learn curriculum v2: 11 -> 16 modules in 5 stages (see docs/LEARN_CURRICULUM_PLAN.md)
--
-- What this does:
--   1. Renames "Idea Validation" -> "Problem Validation" (its resources stay linked)
--   2. Adds 5 new modules: Market Size & Why Now, Competitive Analysis &
--      Positioning, Solution Validation, Business Model & Unit Economics,
--      Fundraising in Africa
--   3. Renumbers all 16 into the new order (Pitching moves 05 -> 14)
--   4. Adds the non-video resources whose links are confirmed. Videos come
--      in a follow-up file once their YouTube IDs are verified.
--
-- Safe to re-run: new modules/resources are only inserted if missing.
-- Self-checking: if the final numbering isn't exactly 1..16 with one module
-- each, the whole transaction rolls back and nothing changes.
-- Titles are matched case- and whitespace-insensitively.

BEGIN;

-- 1. Split "Idea Validation": the existing module becomes Problem Validation
UPDATE learn_modules
SET title = 'Problem Validation',
    description = 'Prove the problem is real before you fall in love with a solution: talk to people the right way and hear what they actually do today.'
WHERE regexp_replace(lower(title), '\s+', '', 'g') = 'ideavalidation';

-- 2. New modules (temporary number 100; step 3 sets the real one)
INSERT INTO learn_modules (module_number, title, description)
SELECT 100, v.title, v.description
FROM (VALUES
  ('Market Size & Why Now',
   'Is there enough of a market, and why is now the moment? Size it bottom-up, customer by customer.'),
  ('Competitive Analysis & Positioning',
   'Know what you are really up against (including "do nothing") and where you can be 10x better.'),
  ('Solution Validation',
   'Test whether people want your solution before you build it: smoke tests, concierge, Wizard of Oz and pre-sales.'),
  ('Business Model & Unit Economics',
   'How you make money, what each customer costs to win and serve, and whether the numbers can ever work.'),
  ('Fundraising in Africa',
   'How early-stage funding actually works for African startups: who invests at pre-seed, what they look for, and the instruments involved.')
) AS v(title, description)
WHERE NOT EXISTS (
  SELECT 1 FROM learn_modules m
  WHERE regexp_replace(lower(m.title), '\s+', '', 'g') = regexp_replace(lower(v.title), '\s+', '', 'g')
);

-- 3. Renumber into the new order
UPDATE learn_modules m
SET module_number = v.n
FROM (VALUES
  ( 1, 'Finding a Real Problem'),
  ( 2, 'Problem Validation'),
  ( 3, 'Market Size & Why Now'),
  ( 4, 'Competitive Analysis & Positioning'),
  ( 5, 'Solution Validation'),
  ( 6, 'Building a First Prototype / MVP'),
  ( 7, 'Getting Your First Customers'),
  ( 8, 'Product-Market Fit'),
  ( 9, 'Business Model & Unit Economics'),
  (10, 'Basic Growth & Metrics'),
  (11, 'Co-founder Dynamics'),
  (12, 'Hiring & Team Building'),
  (13, 'Startup Legal Basics (Nigeria)'),
  (14, 'Pitching Basics'),
  (15, 'Fundraising in Africa'),
  (16, 'Common Founder Mistakes')
) AS v(n, title)
WHERE regexp_replace(lower(m.title), '\s+', '', 'g') = regexp_replace(lower(v.title), '\s+', '', 'g');

DO $$
DECLARE bad INT;
BEGIN
  SELECT COUNT(*) INTO bad FROM (
    SELECT n FROM generate_series(1, 16) n
    LEFT JOIN learn_modules m ON m.module_number = n
    GROUP BY n HAVING COUNT(m.id) <> 1
  ) x;
  IF bad > 0 OR (SELECT COUNT(*) FROM learn_modules) <> 16 THEN
    RAISE EXCEPTION 'Renumbering did not produce exactly one module per number 1-16 (check module titles). Rolled back.';
  END IF;
END $$;

-- 4. Confirmed non-video resources. chapter_id/created_by are copied from
--    an existing module resource (Learn modules are global; the API now
--    shows module-linked resources to every chapter regardless).
WITH src AS (
  SELECT chapter_id, created_by FROM resources
  WHERE learn_module_id IS NOT NULL ORDER BY created_at ASC LIMIT 1
)
INSERT INTO resources (title, description, resource_type, file_url, visibility, chapter_id, created_by, learn_module_id)
SELECT v.title, v.description, v.resource_type, v.file_url, 'all', src.chapter_id, src.created_by, m.id
FROM (VALUES
  ('Problem Validation', 'The Mom Test',
   'Rob Fitzpatrick''s short book on talking to customers without being misled. The method behind most good customer interviews.',
   'book', 'https://www.momtestbook.com/'),

  ('Market Size & Why Now', 'Bottom-Up Market Sizing: What It Is and How to Do It',
   'Count real customers and what each pays, instead of claiming "1% of a huge market". The approach investors trust.',
   'article', 'https://visible.vc/blog/bottom-up-market-sizing'),
  ('Market Size & Why Now', 'Startup Playbook',
   'Sam Altman''s short guide to idea, product, team and execution. Read the "Market" section for this module.',
   'article', 'https://playbook.samaltman.com/'),

  ('Competitive Analysis & Positioning', 'April Dunford''s Positioning Template',
   'Start from the competitive alternatives your customers actually use, then work out what only you can offer.',
   'template', 'https://miro.com/miroverse/april-dunfords-positioning-template/'),

  ('Solution Validation', 'Do Things That Don''t Scale',
   'Paul Graham on recruiting users by hand and delivering manually at first. The thinking behind concierge tests.',
   'article', 'https://paulgraham.com/ds.html'),
  ('Solution Validation', 'Wizard of Oz vs Concierge Testing',
   'The two cheapest ways to test a solution before building it, and when to use each.',
   'article', 'https://www.mindtheproduct.com/wizard-of-oz-vs-concierge-testing-behind-the-curtain-or-behind-the-desk/'),

  ('Product-Market Fit', 'The Only Thing That Matters',
   'Marc Andreessen''s classic essay on product-market fit: what it feels like when you have it, and when you don''t.',
   'article', 'https://pmarchive.com/guide_to_startups_part4.html'),

  ('Business Model & Unit Economics', 'Default Alive or Default Dead?',
   'Paul Graham''s one question for every early startup: on current numbers, do you reach profitability before the money runs out?',
   'article', 'https://paulgraham.com/aord.html'),

  ('Pitching Basics', 'Pitching Your Startup to Grandma',
   'The Grandma Test: if a non-expert can''t explain your startup back to you, the pitch isn''t done yet.',
   'article', 'https://16vc.substack.com/p/pitching-your-startup-to-grandma'),

  ('Fundraising in Africa', 'African Pre-seed Podcast: What Early-Stage Founders in Africa Need Most',
   '54 Collective with investors from TLcom Capital and Ecobank on the kinds of capital available to African founders at pre-seed.',
   'recording', 'https://africanpreseed.transistor.fm/episodes/behind-the-scenes-of-capital-funding-what-early-stage-founders-in-africa-need-most'),
  ('Fundraising in Africa', 'How to Raise Money',
   'Paul Graham''s guide to fundraising at the earliest stage: who to talk to, in what order, and how to close.',
   'article', 'https://paulgraham.com/fr.html'),
  ('Fundraising in Africa', 'YC SAFE Documents',
   'The standard early-stage investment agreement (SAFE), used by many African pre-seed rounds. Read it before you sign one.',
   'guide', 'https://www.ycombinator.com/documents'),

  ('Common Founder Mistakes', 'The 18 Mistakes That Kill Startups',
   'Paul Graham''s list of the most common ways early startups die. Use it as a checklist against your own.',
   'article', 'https://paulgraham.com/startupmistakes.html')
) AS v(module_title, title, description, resource_type, file_url)
JOIN learn_modules m
  ON regexp_replace(lower(m.title), '\s+', '', 'g') = regexp_replace(lower(v.module_title), '\s+', '', 'g')
CROSS JOIN src
WHERE NOT EXISTS (
  SELECT 1 FROM resources r WHERE r.file_url = v.file_url AND r.learn_module_id = m.id
);

COMMIT;

-- Check afterwards:
-- SELECT m.module_number, m.title, COUNT(r.id) AS resources
-- FROM learn_modules m LEFT JOIN resources r ON r.learn_module_id = m.id
-- GROUP BY m.id ORDER BY m.module_number;
