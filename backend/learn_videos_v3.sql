-- Learn videos v3: 35 more videos, chosen to fill the gaps against the 12-week Cohort plan.
--
-- Every ID was checked directly against YouTube (oEmbed: title + channel, and that it can be embedded in the hub)
-- on 2026-11-23. Safe to re-run: a video is skipped if its YouTube ID is already anywhere in the resources table
-- (any module, any URL format). Videos keep the order below within each module.
--
-- Where the new ones help (week of the Cohort plan -> what was thin before):
--   Wk 01 Fundamentals, ideas, co-builders      -> How to Start a Startup, co-founder mistakes and conflict
--   Wk 02 Problem breakdown and validation      -> How to talk to users, running a user interview
--   Wk 03/04 Solution validation, first version -> Building product with Michael Seibel
--   Wk 05 Market sizing and competition         -> bottom-up market sizing
--   Wk 06 How investors read a market           -> how VCs make decisions, metrics investors want
--   Wk 08 Business model and distribution       -> nine business models, pricing, sales playbook, growth
--   Wk 09 Unit economics and financial modelling-> unit economics, metrics, startup finances, financial model
--   Wk 10 Fundraising 101                       -> SAFEs and priced rounds, cold emailing investors, dilution
--   Wk 11 How raising goes, plus legal basics   -> how raising really goes, term sheets, legal and equity basics
--   Wk 12 Storytelling and pitch prep           -> how to pitch, seed pitch, Demo Day, live deck teardown, storytelling
-- After running this, open Admin -> Weekly plan and sessions -> Suggest for every week to attach them as prep.

BEGIN;

WITH src AS (
  SELECT chapter_id, created_by FROM resources
  WHERE learn_module_id IS NOT NULL ORDER BY created_at ASC LIMIT 1
)
INSERT INTO resources (title, description, resource_type, file_url, visibility, chapter_id, created_by, learn_module_id, created_at)
SELECT v.title, v.description, 'recording', 'https://www.youtube.com/watch?v=' || v.yt_id, 'all',
       src.chapter_id, src.created_by, m.id, now() + v.ord * interval '1 second'
FROM (VALUES
  -- Finding a Real Problem
  (1, 'Finding a Real Problem', 'CBYhVcO4WgI', 'How to Start a Startup: Lecture 1',
   'Sam Altman and Dustin Moskovitz open YC''s "How to Start a Startup" course: why to start a company, what founders actually do, and what it takes. Stanford CS183F lecture 1, about 44 minutes. Good first watch for the programme.'),
  (2, 'Finding a Real Problem', '0lJKucu6HJc', 'How to Succeed with a Startup',
   'Sam Altman (then president of YC) on what separates the startups that work from the ones that stall. 16 minutes.'),
  -- Co-founder Dynamics
  (3, 'Co-founder Dynamics', 'dlfjs_eEEzs', 'Co-founder Mistakes That Kill Companies',
   'YC on the co-founder mistakes that quietly kill companies, and how to avoid them before they start. 9 minutes.'),
  (4, 'Co-founder Dynamics', 'bvjyaz4ZiVI', 'How Top Founders Handle Co-founder Conflict',
   'How strong founding teams handle disagreement between co-founders without breaking the company. From Y Combinator, about 43 minutes.'),
  -- Problem Validation
  (5, 'Problem Validation', 'z1iF1c8w5Lg', 'How to Talk to Users',
   'Startup School''s practical guide to talking to users: who to talk to, what to ask, and how to learn the truth about your problem. 18 minutes.'),
  (6, 'Problem Validation', 'qAws7eXItMk', 'How to Run a User Interview with Emmett Shear',
   'Emmett Shear (Twitch co-founder) on how to run a good user interview and what to listen for. From YC''s How to Start a Startup course, about 46 minutes.'),
  -- Building a First Prototype / MVP
  (7, 'Building a First Prototype / MVP', 'C27RVio2rOs', 'Building Product with Michael Seibel',
   'Michael Seibel (YC) on how to build a product early: ship fast, stay close to users and keep improving. A long session of about an hour.'),
  -- Market Size & Why Now
  (8, 'Market Size & Why Now', 'nCYOMU7rKCs', 'The Right Way to Calculate Your Market Size',
   'A clear walk through TAM, SAM and SOM and how to size your market from the bottom up, the way investors trust. Slidebean, 10 minutes.'),
  (9, 'Market Size & Why Now', 'I6iQU4355Ng', 'How Venture Capitalists Make Decisions',
   'A short Stanford GSB study of how venture capitalists decide what to back, which is how an investor reads a market and your chance of a big outcome. 6 minutes.'),
  -- Business Model & Unit Economics
  (10, 'Business Model & Unit Economics', 'yZmjefvXefg', 'Metrics Investors Want and the Nine Business Models',
   'YC partner Anu Hariharan on the metrics investors look for in a business model, and the nine business models most startups fit. About 34 minutes (hosted by SInC IIT Delhi).'),
  (11, 'Business Model & Unit Economics', '4hjiRmgmHiU', 'How to Price for B2B',
   'Startup School on pricing for business customers: what to charge, how to test it and the common mistakes. 18 minutes.'),
  (12, 'Business Model & Unit Economics', 'jwXlo9gy_k4', 'Startup Pricing 101',
   'Kevin Hale (YC) on pricing: the "pricing thermometer" of cost, price and value, and why most startups charge too little. 20 minutes.'),
  (13, 'Business Model & Unit Economics', 'LBC16jhiwak', 'Managing Startup Finances',
   'Kirsty Nathoo, YC''s CFO, on managing startup money: burn, runway and what to check every week. 29 minutes. Core viewing for financial modelling.'),
  (14, 'Business Model & Unit Economics', 'Ye7VeofnBfc', 'Financial Modeling for Startups, Explained',
   'Slidebean on how to build your first startup financial model: the drivers, revenue, costs and cash. 15 minutes.'),
  (15, 'Business Model & Unit Economics', 'AMKgcBzK7cg', 'Unit Economics for Startups',
   'Eric Andrews on unit economics across e-commerce, software and hardware: what to measure per customer and why it decides whether you can scale. 18 minutes.'),
  -- Basic Growth & Metrics
  (16, 'Basic Growth & Metrics', 'fdD4y4Civp4', 'Consumer Startup Metrics',
   'Tom Blomfield (YC; founder of Monzo) on the numbers consumer startups track: growth, retention, unit economics and NPS. 22 minutes.'),
  (17, 'Basic Growth & Metrics', '_mKeVGSqQac', 'B2B Startup Metrics',
   'The same idea for business-to-business startups: the metrics that show whether it is working. Startup School, 24 minutes.'),
  (18, 'Basic Growth & Metrics', 'DH7REvnQ1y4', 'The Sales Playbook for Founders',
   'Startup School on how founders sell before they have a sales team, and how to find and test the channels that bring customers. 19 minutes.'),
  (19, 'Basic Growth & Metrics', '6lY9CYIY4pQ', 'Growth for Startups',
   'Gustaf Alstromer (YC) on growth: how to find the distribution channels that work and keep growing. 39 minutes.'),
  -- Fundraising in Africa
  (20, 'Fundraising in Africa', 'Dk6JNTDec9I', 'Understanding SAFEs and Priced Equity Rounds',
   'Kirsty Nathoo (YC) explains how SAFEs and priced equity rounds work, in plain language, with valuation and dilution examples. 45 minutes.'),
  (21, 'Fundraising in Africa', 'A3MmYbH1hbs', 'How to Cold Email Investors',
   'Michael Seibel (YC) on how to write a cold email to an investor that actually gets a reply. 8 minutes.'),
  (22, 'Fundraising in Africa', 'PtTDmeU-Kok', 'How SAFEs and Convertible Notes Work',
   'Carta explains the two most common early funding instruments in five minutes.'),
  (23, 'Fundraising in Africa', '5vaXt-Awuq4', 'How Dilution Works',
   'Carta on how your ownership shrinks when you raise money, and how to think about it. 3 minutes.'),
  (24, 'Fundraising in Africa', '0JBOSmRo8js', 'How to Raise Money',
   'Marc Andreessen, Ron Conway and Parker Conrad on how raising money really goes: the meetings, the pressure and the mistakes. From YC''s How to Start a Startup, about 50 minutes.'),
  (25, 'Fundraising in Africa', 'wnyI7ZM_Mrk', 'Understanding Investor Terms and Incentives',
   'Dalton Caldwell and Michael Seibel on what investor terms are for, what investors want, and the rookie mistakes. 10 minutes.'),
  (26, 'Fundraising in Africa', 'W01Qm64kvSs', 'A Startup Term Sheet Explained by a Lawyer',
   'A lawyer explains a term sheet, part 1: the offering terms every founder should understand before signing. Carta, 5 minutes.'),
  (27, 'Fundraising in Africa', 'FK7lYf1UZZ8', '5 Biggest Term Sheet Mistakes Founders Make',
   'Dreamit on the five term sheet mistakes founders make most often, and how to avoid them. 18 minutes.'),
  -- Startup Legal Basics (Nigeria)
  (28, 'Startup Legal Basics (Nigeria)', 'wH3TKpALlw4', 'Starting a Company: Key Terms You Should Know',
   'Startup School on the key legal and equity terms to know when you start a company. 18 minutes.'),
  (29, 'Startup Legal Basics (Nigeria)', 'sd9yLmJ1Jfk', 'Legal and Accounting Basics for Startups',
   'Kirsty Nathoo and Carolynn Levy (YC) on the legal and accounting basics every startup needs: incorporation, equity and the paperwork around raising money. About 48 minutes.'),
  (30, 'Startup Legal Basics (Nigeria)', '4WaJD0MF4q4', 'How Startup Equity Really Works',
   'Slidebean on startup equity: who gets what and why, and how shares, vesting and options fit together. 9 minutes.'),
  -- Pitching Basics
  (31, 'Pitching Basics', '17XZGUX_9iM', 'How to Pitch Your Startup',
   'Kevin Hale (YC) on how to pitch your startup: package your idea so an investor understands it quickly. 28 minutes. Core viewing for pitch prep.'),
  (32, 'Pitching Basics', 'lw2X3PxKlAY', 'How to Pitch Your Seed-Stage Startup',
   'Michael Seibel (YC) on how to pitch a seed-stage startup: what to say and in what order. About 29 minutes (SaaStr).'),
  (33, 'Pitching Basics', 'IO11PLB2UV8', 'Demo Day: How to Deliver a Startup Pitch Deck',
   'Slidebean on how to deliver a startup pitch deck on stage at Demo Day. 8 minutes.'),
  (34, 'Pitching Basics', '30Fll6KuDuQ', 'Live Pitch Deck Teardown with VCs',
   'A live teardown: VCs give real-time feedback on startup pitch decks from the audience. TechCrunch Disrupt 2024, about 37 minutes. Watch it before the deck teardown session.'),
  (35, 'Pitching Basics', 'e9w8B0H0Fls', 'How to Tell the Story of Your Business',
   'Donald Miller (StoryBrand) on how to tell the story of your business so that people understand it and care. 28 minutes.')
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
