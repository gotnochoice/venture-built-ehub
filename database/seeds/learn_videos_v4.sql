-- Learn videos v4: 23 videos on how the startup world works, for Week 1 of the Cohort plan and for the Community path.
--
-- What is a startup, what founders do, how to find and choose a co-founder, what venture capitalists, angel investors and
-- accelerators are, the funding stages, bootstrapping versus raising, and the African and Nigerian startup ecosystem.
--
-- Every ID was checked directly against YouTube (oEmbed: it exists and can be embedded in the hub) on 2026-11-27.
-- Safe to re-run: a video is skipped if its YouTube ID is already anywhere in the resources table (any module, any URL format).
-- After running, open Admin -> Weekly plan and sessions -> "Suggest for every week" to attach them as prep. Week 1 picks from these.
--
-- Where they go:
--   Finding a Real Problem   -> what a startup is, how startups work, a student founder's guide
--   Co-founder Dynamics      -> finding a co-founder, a technical co-founder, equity split, what a CEO does
--   Fundraising in Africa    -> venture capital, angels, accelerators, funding stages, bootstrapping, African and Nigerian ecosystem

BEGIN;

WITH src AS (
  SELECT chapter_id, created_by FROM resources
  WHERE learn_module_id IS NOT NULL ORDER BY created_at ASC LIMIT 1
)
INSERT INTO resources (title, description, resource_type, file_url, visibility, chapter_id, created_by, learn_module_id, created_at)
SELECT v.title, v.description, 'recording', 'https://www.youtube.com/watch?v=' || v.yt_id, 'all',
       src.chapter_id, src.created_by, m.id, now() + (100 + v.ord) * interval '1 second'
FROM (VALUES
  -- What a startup is, and how the startup world works
  (-2, 'Finding a Real Problem', 'k26DOtwPN7s', 'Startup vs Small Business. What''s the difference?',
   'Slidebean (Startups 101) on what separates a startup from a small business: growth, scale, risk and how each is funded. About 7 minutes. Watch this first.'),
  (-1, 'Finding a Real Problem', 'xhnBYdJ2fK8', 'Small Business vs. Startup. 2 Minutes to See Why',
   'Steve Blank, the entrepreneur and Stanford lecturer who wrote the lean startup method, explains in under three minutes why a startup is a different kind of company from a small business.'),
  (1, 'Finding a Real Problem', '8Pi-FVQ0RL8', 'What is a Startup? [Startups Explained]',
   'A short explainer of what a startup is and how it differs from an ordinary small business. Start here if the word is new to you. About 8 minutes.'),
  (2, 'Finding a Real Problem', 'g1WG4D0Aiek', 'The Complete Guide to Startups',
   'A fast tour of how startups work: from an idea to a company, how they are funded, and how the startup ecosystem fits together. About 8 minutes.'),
  (3, 'Finding a Real Problem', 'O5KCB2p6SB8', 'The Student''s Guide To Becoming A Successful Startup Founder',
   'Y Combinator''s advice for students who want to start a startup: how to begin while still in school, how to find an idea and a co-founder, and what to expect. About 24 minutes.'),
  -- Co-founders and the founder's job
  (4, 'Co-founder Dynamics', 'Fk9BCr5pLTU', 'How To Find A Co-Founder',
   'Y Combinator''s Startup School on where to find a co-founder, what to look for, and how to test a working relationship before you commit. About 21 minutes.'),
  (5, 'Co-founder Dynamics', 'prKi3-rUPHc', 'How to Find the Right Co-founder',
   'A longer Y Combinator talk on choosing the right co-founder: complementary skills, shared commitment, and how to tell whether it will work. About 29 minutes.'),
  (6, 'Co-founder Dynamics', 'd7tDaFr5EYA', 'How to Find a Technical Cofounder - Michael Seibel',
   'Michael Seibel of Y Combinator on how a non-technical founder can find a technical co-founder. About 5 minutes.'),
  (7, 'Co-founder Dynamics', '9NhEBVPlJs4', 'How Much Equity to Give Your Cofounder - Michael Seibel',
   'Michael Seibel of Y Combinator on how to split equity between co-founders, and why it should be done early. About 4 minutes.'),
  (8, 'Co-founder Dynamics', 'Xa6zsbXGQ5M', 'Should you be the CEO?',
   'Garry Tan of Y Combinator on whether you should be the CEO of your startup, and what the role asks of you. About 7 minutes.'),
  (9, 'Co-founder Dynamics', 'vz9n-2W33WY', 'What Does a Startup CEO Do: Roles and Responsibilities',
   'Slidebean on what a startup CEO actually does day to day, and how the founders'' roles divide. About 7 minutes.'),
  -- Investors: venture capital, angels, accelerators, funding stages
  (10, 'Fundraising in Africa', 'u8fDxtfw9RI', 'What do venture capitalists actually do?',
   'A plain explanation of what venture capitalists do: how a VC fund raises money, what they look for, and how they make returns. About 7 minutes.'),
  (11, 'Fundraising in Africa', 'a4aUX5u90oA', 'If You Know Nothing About Venture Capital, Watch This First',
   'Forbes in two minutes: the basic idea of venture capital for someone starting from zero.'),
  (12, 'Fundraising in Africa', 'ZEcg1X_ErN0', 'Venture Capital EXPLAINED',
   'What venture capital is, who the investors are, and how funds invest in startups. About 11 minutes.'),
  (13, 'Fundraising in Africa', 'ziO3L124M2I', 'Angel Investors vs Venture Capitalists',
   'The difference between angel investors and venture capital firms: who they are, how much they invest, and when to approach each. About 5 minutes.'),
  (14, 'Fundraising in Africa', '8DVKKMte3M4', 'Startup Accelerators vs Incubators',
   'What accelerators and incubators are, how they differ, and what a startup gets from each. About 6 minutes.'),
  (15, 'Fundraising in Africa', '5GXx5c53c5s', 'Startup Funding Explained: Series A vs Seed',
   'Slidebean on the funding stages: pre-seed, seed and Series A, what each is for, and what investors expect at each. About 15 minutes.'),
  (16, 'Fundraising in Africa', '78Zxx3o55PM', 'How to Raise Startup Funding: EVERYTHING You Need to Know',
   'An overview of raising startup money: the kinds of investors, the stages, equity and dilution, and how a round works. About 12 minutes.'),
  (17, 'Fundraising in Africa', 'D81y-kh11oI', 'Should Your Startup Bootstrap or Raise Venture Capital?',
   'Y Combinator on whether to raise venture capital or grow with your own money, and the trade-offs of each. About 14 minutes.'),
  -- The African and Nigerian startup ecosystem
  (18, 'Fundraising in Africa', '4aZDNO7c8Z8', 'Why Investors Are Piling into African Startups',
   'Bloomberg Originals on why venture capital is flowing into African startups, and what that means for founders. About 16 minutes.'),
  (19, 'Fundraising in Africa', 'iu_r3CF6Mz0', 'Is the Africa Startup Space Ripe for Investment?',
   'Bloomberg Television on the state of the African startup scene and its investors. About 11 minutes.'),
  (20, 'Fundraising in Africa', 'ab1X1DEdxIo', 'Why Lagos Has Become One of Africa''s Leading Tech Hubs',
   'Why Lagos is one of Africa''s leading startup cities: the founders, the investors and the community. About 15 minutes.'),
  (21, 'Fundraising in Africa', '2e3qXws-LS4', 'Secrets to Growing a Thriving Tech Ecosystem in Nigeria',
   'A Startup Lagos expert panel on what it takes to grow a thriving tech ecosystem in Nigeria. About 34 minutes.')
) AS v(ord, module_title, yt_id, title, description)
JOIN learn_modules m
  ON regexp_replace(lower(m.title), '\s+', '', 'g') = regexp_replace(lower(v.module_title), '\s+', '', 'g')
CROSS JOIN src
WHERE NOT EXISTS (
  SELECT 1 FROM resources r WHERE r.file_url LIKE '%' || v.yt_id || '%'
);

COMMIT;

-- Check afterwards: videos per module
-- SELECT m.module_number, m.title, COUNT(r.id) AS total
-- FROM learn_modules m LEFT JOIN resources r ON r.learn_module_id = m.id
-- GROUP BY m.id ORDER BY m.module_number;
