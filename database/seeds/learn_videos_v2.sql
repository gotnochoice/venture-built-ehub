-- Learn videos v2: 22 more videos across 11 modules.
--
-- Every ID was checked directly against YouTube (oEmbed: title + channel)
-- on 2026-10-31. Safe to re-run: a video is skipped if its YouTube ID is
-- already anywhere in the resources table (any module, any URL format).
-- Videos keep the order below within each module.

BEGIN;

WITH src AS (
  SELECT chapter_id, created_by FROM resources
  WHERE learn_module_id IS NOT NULL ORDER BY created_at ASC LIMIT 1
)
INSERT INTO resources (title, description, resource_type, file_url, visibility, chapter_id, created_by, learn_module_id, created_at)
SELECT v.title, v.description, 'recording', 'https://www.youtube.com/watch?v=' || v.yt_id, 'all',
       src.chapter_id, src.created_by, m.id, now() + v.ord * interval '1 second'
FROM (VALUES
  -- 02 Problem Validation
  ( 1, 'Problem Validation', 'vDXkpJw16os', 'How to Get and Test Startup Ideas',
   'Michael Seibel (YC) on where good ideas come from and how to test them quickly before you commit. 6 minutes.'),
  ( 2, 'Problem Validation', 'Stc0beAxavY', 'The Jobs to Be Done Theory',
   'Clay Christensen''s famous milkshake story: customers "hire" products to do a job. Find the job and you find the real problem.'),
  ( 3, 'Problem Validation', 'FG1Fa-t4AEQ', 'How to Talk to Customers with Rob Fitzpatrick',
   'The author of The Mom Test, in a long-form session on customer conversations and early-stage startup advice. About an hour; worth it.'),

  -- 03 Market Size & Why Now
  ( 4, 'Market Size & Why Now', 'M_RMTC2YmXY', 'How to Calculate Total Addressable Market (TAM)',
   'Slidebean walks through TAM, SAM and SOM, and why investors trust a bottom-up number over a top-down guess.'),

  -- 04 Competitive Analysis & Positioning
  ( 5, 'Competitive Analysis & Positioning', 'tzsmJtKZ2No', 'How To Compete With Amazon and Google',
   'YC partners on why founders overestimate competitors, and how a small startup beats a giant with structural advantages.'),
  ( 6, 'Competitive Analysis & Positioning', 'tlfSkPdQDSU', 'How to Nail Product Positioning',
   'April Dunford, author of Obviously Awesome, on positioning against the alternatives your customers actually consider.'),

  -- 05 Solution Validation
  ( 7, 'Solution Validation', '3sUozPcH4fY', 'Build the Right It',
   'Alberto Savoia (Google''s first engineering director) at Stanford on pretotyping: test whether people want it before you build it.'),
  ( 8, 'Solution Validation', 'LfbLRT4QtWs', 'An Introduction to Pretotyping: The Palm Pilot Examples',
   'Savoia on the Palm Pilot story, where the founder carried a block of wood in his pocket to test the idea before building anything.'),
  ( 9, 'Solution Validation', 'O_xjb7LB7VY', 'Prototyping Everything',
   'Rob Fitzpatrick, author of The Mom Test, on testing ideas cheaply and early instead of betting months on a build.'),

  -- 06 Building a First Prototype / MVP
  (10, 'Building a First Prototype / MVP', '1hHMwLxN6EM', 'How to Plan an MVP',
   'Michael Seibel (YC) on scoping a ridiculously simple first version so you can get it in front of users fast.'),
  (11, 'Building a First Prototype / MVP', '3xU050kMbHM', 'How to Launch (Again and Again)',
   'Kat Mañalac (YC) on why launching is not one big moment but something you keep doing.'),
  (12, 'Building a First Prototype / MVP', 'u36A-YTxiOw', 'The Best Way To Launch Your Startup',
   'YC Startup School on getting your first version out the door and in front of real users.'),

  -- 07 Getting Your First Customers
  (13, 'Getting Your First Customers', 'hyYCn_kAngI', 'How to Get Your First Customers',
   'Gustaf Alströmer (YC) on finding your first customers by hand: who to talk to, how to reach them, and asking for payment early.'),
  (14, 'Getting Your First Customers', '_FBivfgOvuE', 'How to Get Your First 10 Customers',
   'YC on the unscalable, one-by-one work of landing your first ten customers.'),
  (15, 'Getting Your First Customers', 'NZp5j5hvn9I', '50 Founders Share How They Got Their First Customers',
   'Four minutes of real founders saying exactly how they found their first customers. Proof that it''s usually manual.'),

  -- 11 Co-founder Dynamics
  (16, 'Co-founder Dynamics', '9NhEBVPlJs4', 'How Much Equity to Give Your Cofounder',
   'Michael Seibel (YC) on splitting equity with your co-founder, and why being generous avoids a lot of pain later.'),

  -- 12 Hiring & Team Building
  (17, 'Hiring & Team Building', 'CUZ6PKJZvXE', 'Don''t Make These Hiring Mistakes',
   'YC on the most common hiring mistakes early founders make, and how to avoid them.'),
  (18, 'Hiring & Team Building', 'B2QdN0-fAbw', 'How Much Equity Should I Give My First Employees?',
   'YC partner Tim Brady on how to think about equity for your first hires. 5 minutes.'),

  -- 13 Startup Legal Basics (Nigeria)
  (19, 'Startup Legal Basics (Nigeria)', 'W7V5gv5WiVY', 'How the Nigerian Startup Act Can Help Your Startup Scale',
   'Lawyer and author Omoruyi Edoigiawerie on Techpoint Africa, on what the Nigerian Startup Act 2022 means for founders.'),
  (20, 'Startup Legal Basics (Nigeria)', '7fDzNwZgawQ', 'Company Registration on the New CAC Portal',
   'A step-by-step walkthrough of registering a company on the Corporate Affairs Commission''s online portal (ICRP).'),

  -- 15 Fundraising in Africa
  (21, 'Fundraising in Africa', 'Q24pc1-4diQ', 'How Y Combinator & Microtraction Invest in African Startups',
   'The Flip on how YC and Lagos-based pre-seed investor Microtraction think about backing early African startups.'),

  -- 16 Common Founder Mistakes
  (22, 'Common Founder Mistakes', 'D56QeyyQMLI', 'The Biggest Mistakes First-Time Founders Make',
   'Michael Seibel (YC) on the mistakes he sees first-time founders make over and over. 7 minutes.')
) AS v(ord, module_title, yt_id, title, description)
JOIN learn_modules m
  ON regexp_replace(lower(m.title), '\s+', '', 'g') = regexp_replace(lower(v.module_title), '\s+', '', 'g')
CROSS JOIN src
WHERE NOT EXISTS (
  SELECT 1 FROM resources r WHERE r.file_url LIKE '%' || v.yt_id || '%'
);

COMMIT;

-- Check afterwards: videos per module
-- SELECT m.module_number, m.title,
--        COUNT(r.id) FILTER (WHERE r.file_url ~ '(youtube\.com|youtu\.be)') AS videos,
--        COUNT(r.id) AS total
-- FROM learn_modules m LEFT JOIN resources r ON r.learn_module_id = m.id
-- GROUP BY m.id ORDER BY m.module_number;
