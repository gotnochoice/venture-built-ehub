-- Opportunities seed v2: founder funding, cloud credits and software/AI perks.
-- Adds new types (credits, perk) - no schema change needed. Safe to re-run:
-- a title that already exists in a chapter is skipped. Needs opportunities_v1.sql first.
-- Researched 6 Nov 2026 from each programme's own page where reachable; terms
-- change often, so each card tells members to confirm on the official page.

INSERT INTO opportunities (chapter_id, title, kind, organisation, description, link, location, deadline, status)
SELECT c.id, v.title, v.kind, v.organisation, v.description, v.link, v.location, NULL::date, v.status
FROM chapters c
CROSS JOIN (VALUES
  ('The Pitch by Deel', 'competition', 'Deel',
   E'Fit for you: Good if you already have a startup idea with a real customer. No cost to apply.\nUp to $50,000 for up to 100 regional winners and up to $1M (SAFE investment) for global champions, plus founder perks.\nWho: pre-seed, seed and early Series A startups. One application covers the whole programme after you pick your main region.\nHeads up: the 2026 round is confirmed (applications close two weeks before each regional event). A 2027 round has been announced but dates are not confirmed yet, so check the page.',
   'https://www.deel.com/the-pitch-by-deel/apply/', 'Regional events, then a global final', 'published'),
  ('Google for Startups Cloud Program', 'credits', 'Google Cloud',
   E'Fit for you: Medium. Best once you have a working first version (MVP) and a business model.\nStart tier: from about $2,000 in Google Cloud credits for early startups. Higher tiers (up to $350,000, with an AI track) are for funded or AI-first companies and usually need an investor or partner.\nGoogle decides each application, so apply when you have something to show.',
   'https://cloud.google.com/startup', 'Online', 'published'),
  ('Microsoft for Startups Founders Hub', 'credits', 'Microsoft',
   E'Fit for you: High. You do not need funding to join, so this is one of the easiest to get into.\nUp to $150,000 in Azure credits that unlock in stages as you grow (about $5,000 after business verification), plus tools and mentoring.\nTips: use a personal Microsoft account, have a simple website or profile ready, and do not use a school account.',
   'https://www.microsoft.com/en-us/startups', 'Online', 'published'),
  ('AWS Activate (Founders package)', 'credits', 'Amazon Web Services',
   E'Fit for you: High for anyone with an early product and a simple website.\n$1,000 in AWS credits for self-funded founders (some can get up to $5,000 more). Bigger Portfolio credits come through an accelerator or investor partner.\nRules: pre-Series B, company founded in the last 10 years, a website or company profile, and a new AWS account. You need an AWS Builder ID to apply.',
   'https://aws.amazon.com/startups/credits', 'Online', 'published'),
  ('Cloudflare for Startups', 'credits', 'Cloudflare',
   E'Fit for you: Medium to high. Founders who have raised under $50,000 can use the bootstrapped route.\nCredits start around $5,000 for bootstrapped startups and go up to $250,000 through approved investor or accelerator partners. Credits cover Cloudflare products only (hosting, security, Workers, storage) and last up to a year.\nYou need a website, a company LinkedIn page and a working email address. Confirm the current amounts on the official page.',
   'https://www.cloudflare.com/startups/', 'Online', 'published'),
  ('PostHog for Startups', 'credits', 'PostHog',
   E'Fit for you: High for any app or website you are building.\n$50,000 in credits for product analytics, session replay and feature flags, valid for 12 months.\nRules: company less than 2 years old, under $5M raised, not acquired. Approval is quick and checked afterwards.',
   'https://posthog.com/startups', 'Online', 'published'),
  ('NVIDIA Inception', 'credits', 'NVIDIA',
   E'Fit for you: Medium. For startups building with AI.\nFree to join, no equity taken. Benefits include training credits, software tools, cloud credits from partners and preferred prices on NVIDIA products. Credits differ by member, so not everyone gets GPU time.\nYou need an incorporated company, a working website and two contacts (one technical, one business).',
   'https://www.nvidia.com/en-us/startups/', 'Online', 'published'),
  ('Vercel for Startups', 'credits', 'Vercel',
   E'Fit for you: Low for now. Worth knowing about, but you need a partner first.\nUp to $30,000 in Vercel credits. You must show proof of affiliation with an approved Vercel partner (an accelerator or investor), have raised Series A or less, and apply within 12 months of your last round.\nThe hub itself runs fine on the free plan. Ask the Venture Built team if you think you qualify through a partner.',
   'https://vercel.com/startups/credits', 'Online', 'published'),
  ('ElevenLabs Startup Grants', 'perk', 'ElevenLabs',
   E'Fit for you: Good if your product uses voice or audio.\n12 months of free AI voice (about 33 million credits, roughly 680 hours of conversational audio, valued at over $4,000).\nOpen to startups with fewer than 25 people anywhere in the world. Apply with a business email, one application per company, and describe your voice use case.\nYou must show the ElevenLabs Grants logo on your site for the 12 months.',
   'https://elevenlabs.io/startup-grants', 'Online', 'published'),
  ('Notion for Startups', 'perk', 'Notion',
   E'Fit for you: High. Easy to get and useful for any team.\nFree months on a paid Notion plan with AI: up to 6 months through a partner code (ask the Venture Built team or an accelerator you belong to), or about 3 months if you apply directly.\nRules: new to paid Notion, fewer than 100 people, a public company website and a company email address.',
   'https://www.notion.com/startups', 'Online', 'published'),
  ('Claude for Startups', 'perk', 'Anthropic',
   E'Not open right now: the current group is full and new applications are paused. Join the Claude Startups newsletter on the page to hear when the next group opens.\nWhen open: up to $45,000 in partner discounts and credits, plus events and live sessions for founders building with Claude. API credits cover the Claude API only.\nWe will switch this on when applications reopen.',
   'https://claude.com/programs/startups', 'Online', 'archived')
) AS v(title, kind, organisation, description, link, location, status)
WHERE NOT EXISTS (
  SELECT 1 FROM opportunities o WHERE o.chapter_id = c.id AND o.title = v.title
);
