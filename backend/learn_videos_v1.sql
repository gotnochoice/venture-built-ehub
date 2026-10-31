-- Learn videos v1: 8 videos for the new / thin modules.
--
-- Run AFTER learn_curriculum_v2.sql. Safe to re-run (skips any video
-- already linked to the same module).
--
-- Every YouTube ID below was matched to its exact title by at least two
-- independent sources (video-summary indexes such as Summify, Glasp,
-- VideoHighlight, Chaindesk). IDs with only one source were left out.

BEGIN;

WITH src AS (
  SELECT chapter_id, created_by FROM resources
  WHERE learn_module_id IS NOT NULL ORDER BY created_at ASC LIMIT 1
)
INSERT INTO resources (title, description, resource_type, file_url, visibility, chapter_id, created_by, learn_module_id)
SELECT v.title, v.description, 'recording', v.file_url, 'all', src.chapter_id, src.created_by, m.id
FROM (VALUES
  ('Problem Validation', 'How to Talk to Users (Eric Migicovsky)',
   'Pebble founder Eric Migicovsky on user interviews: ask about what people actually did, never pitch, and listen more than you talk. Built on The Mom Test.',
   'https://www.youtube.com/watch?v=MT4Ig2uqjTc'),

  ('Market Size & Why Now', 'How to Evaluate Startup Ideas',
   'Kevin Hale (YC) on treating your idea as a hypothesis about fast growth, and what makes a problem popular, growing, urgent, expensive or frequent.',
   'https://www.youtube.com/watch?v=DOtCl5PU8F0'),

  ('Competitive Analysis & Positioning', 'Competition is for Losers',
   'Peter Thiel''s Stanford lecture on why great startups aim to own a small market outright instead of fighting head-on in a crowded one.',
   'https://www.youtube.com/watch?v=3Fx5Q8xGU8k'),

  ('Product-Market Fit', 'How to Find Product Market Fit',
   'Weebly founder David Rusenko on the long road to product-market fit, and the signals that tell you when you have it.',
   'https://www.youtube.com/watch?v=0LNQxT9LvM0'),

  ('Business Model & Unit Economics', 'Startup Business Models and Pricing',
   'Aaron Epstein (YC) on the handful of business models behind nearly every billion-dollar company, and how to price your product.',
   'https://www.youtube.com/watch?v=oWZbWzAyHAE'),

  ('Basic Growth & Metrics', 'The Original Growth Hacker Reveals His Secrets',
   'Sean Ellis, who coined "growth hacking" and created the 40% product-market fit survey, on how to grow once something is working (Lenny''s Podcast).',
   'https://www.youtube.com/watch?v=VjJ6xcv7e8s'),

  ('Co-founder Dynamics', 'How to Find a Cofounder',
   'Kat Mañalac (YC) on where strong co-founders usually come from and what to check before you commit to one.',
   'https://www.youtube.com/watch?v=CRLzkbtKPGM'),

  ('Fundraising in Africa', 'How Startup Fundraising Works',
   'Brad Flora (YC) breaks down seven myths about raising a first round, and why investor rejection is a normal part of the process.',
   'https://www.youtube.com/watch?v=zBUhQPPS9AY')
) AS v(module_title, title, description, file_url)
JOIN learn_modules m
  ON regexp_replace(lower(m.title), '\s+', '', 'g') = regexp_replace(lower(v.module_title), '\s+', '', 'g')
CROSS JOIN src
WHERE NOT EXISTS (
  SELECT 1 FROM resources r WHERE r.file_url = v.file_url AND r.learn_module_id = m.id
);

COMMIT;

-- Check afterwards (expect 8 rows):
-- SELECT m.module_number, m.title, r.title AS video
-- FROM resources r JOIN learn_modules m ON m.id = r.learn_module_id
-- WHERE r.file_url LIKE 'https://www.youtube.com/watch?v=%' AND r.created_at > now() - interval '1 hour'
-- ORDER BY m.module_number;
