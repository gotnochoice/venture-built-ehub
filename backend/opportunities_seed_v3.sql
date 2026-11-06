-- Opportunities seed v3: startup programmes grouped by who can apply.
-- Replaces the earlier v2 seed. Safe to re-run: it first removes the earlier copies of
-- these 11 programmes (only ones with no poster, so anything an admin added by hand is kept),
-- then adds them again. Needs opportunities_v1.sql first.
-- Researched 6 Nov 2026; terms change often, so members are told to confirm on the page.

DELETE FROM opportunities WHERE posted_by IS NULL AND title IN (
  'The Pitch by Deel',
  'Microsoft for Startups Founders Hub',
  'PostHog for Startups',
  'AWS Activate (Founders package)',
  'Cloudflare for Startups',
  'Google for Startups Cloud Program',
  'Notion for Startups',
  'ElevenLabs Startup Grants',
  'NVIDIA Inception',
  'Vercel for Startups',
  'Claude for Startups'
);

INSERT INTO opportunities (chapter_id, title, kind, organisation, description, link, location, deadline, status)
SELECT c.id, v.title, v.kind, v.organisation, v.description, v.link, v.location, NULL::date, v.status
FROM chapters c
CROSS JOIN (VALUES
  ('The Pitch by Deel', 'competition', 'Deel',
   E'Fit for you: Good if you already have a startup idea and a real customer.\nYou get: Up to $50,000 for up to 100 regional winners. Up to $1M (SAFE investment) for global champions.\nWho can apply: Pre-seed, seed and early Series A startups. No cost to apply.\nYou need: To pick one main region. One application covers the whole programme.\nHeads up: The 2026 round is confirmed and applications close two weeks before each regional event. A 2027 round is announced but the dates are not confirmed, so check the page.',
   'https://www.deel.com/the-pitch-by-deel/apply/', 'Regional events, then a global final', 'published'),
  ('Microsoft for Startups Founders Hub', 'credits', 'Microsoft',
   E'Fit for you: High. One of the easiest to get into.\nYou get: Up to $150,000 in Azure credits that unlock in stages. About $5,000 after business verification.\nWho can apply: Anyone building software or an AI product. No funding needed.\nYou need: A personal Microsoft account (not a school account) and a simple website or profile.\nHeads up: Credits unlock as you grow, so you will not get the full amount on day one.\nStage: start',
   'https://www.microsoft.com/en-us/startups', 'Online', 'published'),
  ('PostHog for Startups', 'credits', 'PostHog',
   E'Fit for you: High for any app or website you are building.\nYou get: $50,000 in credits for product analytics, session replay and feature flags. Valid for 12 months.\nWho can apply: Companies under 2 years old that have raised under $5M and are not acquired.\nYou need: A PostHog account.\nHeads up: Approval is quick and checked afterwards, so apply honestly.\nStage: start',
   'https://posthog.com/startups', 'Online', 'published'),
  ('AWS Activate (Founders package)', 'credits', 'Amazon Web Services',
   E'Fit for you: High once you have an early product and a simple website.\nYou get: $1,000 in AWS credits. Some founders can get up to $5,000 more.\nWho can apply: Self-funded or pre-Series B startups founded in the last 10 years.\nYou need: A website or company profile, an AWS Builder ID and a new AWS account.\nHeads up: Bigger Portfolio credits come through an accelerator or investor partner.\nStage: build',
   'https://aws.amazon.com/startups/credits', 'Online', 'published'),
  ('Cloudflare for Startups', 'credits', 'Cloudflare',
   E'Fit for you: Medium to high. Use the bootstrapped route if you have raised under $50,000.\nYou get: About $5,000 in credits for bootstrapped startups. Up to $250,000 through approved partners. Valid up to a year.\nWho can apply: Technology startups with some sign of traction.\nYou need: A website, a company LinkedIn page and a working email address.\nHeads up: Credits cover Cloudflare products only. Confirm the current amounts on the page.\nStage: build',
   'https://www.cloudflare.com/startups/', 'Online', 'published'),
  ('Google for Startups Cloud Program', 'credits', 'Google Cloud',
   E'Fit for you: Medium. Best once you have a working first version and a business model.\nYou get: From about $2,000 in Google Cloud credits (Start tier).\nWho can apply: Early startups with a working first version (MVP).\nYou need: A clear business model and a company website.\nHeads up: Higher tiers (up to $350,000, with an AI track) are for funded or AI-first companies and usually need an investor or partner. Google decides each application.\nStage: build',
   'https://cloud.google.com/startup', 'Online', 'published'),
  ('Notion for Startups', 'perk', 'Notion',
   E'Fit for you: High. Easy to get and useful for any team.\nYou get: About 3 months of a paid Notion plan with AI if you apply directly. Up to 6 months with a partner code.\nWho can apply: Teams under 100 people that are new to paid Notion.\nYou need: A public company website and a company email address.\nHeads up: Ask the Venture Built team or an accelerator you belong to for a partner code.\nStage: build',
   'https://www.notion.com/startups', 'Online', 'published'),
  ('ElevenLabs Startup Grants', 'perk', 'ElevenLabs',
   E'Fit for you: Good if your product uses voice or audio.\nYou get: 12 months of free AI voice. About 33 million credits, roughly 680 hours of audio (worth over $4,000).\nWho can apply: Startups with fewer than 25 people, anywhere in the world.\nYou need: A business email and a description of your voice use case. One application per company.\nHeads up: You must show the ElevenLabs Grants logo on your site for the 12 months.\nStage: build',
   'https://elevenlabs.io/startup-grants', 'Online', 'published'),
  ('NVIDIA Inception', 'credits', 'NVIDIA',
   E'Fit for you: Medium. For startups building with AI.\nYou get: Training credits, software tools, partner cloud credits and better prices on NVIDIA products. Free to join, no equity taken.\nWho can apply: Incorporated AI startups. Revenue is not required.\nYou need: A registered company, a working website and two contacts (one technical, one business).\nHeads up: Benefits differ by member. Not everyone gets GPU time.\nStage: partner',
   'https://www.nvidia.com/en-us/startups/', 'Online', 'published'),
  ('Vercel for Startups', 'credits', 'Vercel',
   E'Fit for you: Low for now. You need a partner first.\nYou get: Up to $30,000 in Vercel credits.\nWho can apply: Startups that have raised Series A or less, within 12 months of their last round.\nYou need: Proof you belong to an approved Vercel partner, such as an accelerator or investor.\nHeads up: The hub itself runs fine on the free plan.\nStage: partner',
   'https://vercel.com/startups/credits', 'Online', 'published'),
  ('Claude for Startups', 'perk', 'Anthropic',
   E'Not open right now: the current group is full and new applications are paused.\nYou get: Up to $45,000 in partner discounts and credits, plus events and live sessions for founders building with Claude.\nHeads up: Join the newsletter on the page to hear when the next group opens. We will switch this on then.\nStage: partner',
   'https://claude.com/programs/startups', 'Online', 'archived')
) AS v(title, kind, organisation, description, link, location, status);
