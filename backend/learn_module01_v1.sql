-- Module 01 "Finding a Real Problem": 4 more videos + 2 essays.
-- Videos checked against YouTube oEmbed (title + channel) on 2026-10-31.
-- Safe to re-run: skips anything whose YouTube ID / URL is already in the library.

BEGIN;

WITH src AS (
  SELECT chapter_id, created_by FROM resources
  WHERE learn_module_id IS NOT NULL ORDER BY created_at ASC LIMIT 1
)
INSERT INTO resources (title, description, resource_type, file_url, visibility, chapter_id, created_by, learn_module_id, created_at)
SELECT v.title, v.description, v.resource_type, v.file_url, 'all',
       src.chapter_id, src.created_by, m.id, now() + v.ord * interval '1 second'
FROM (VALUES
  (1, 'recording', 'https://www.youtube.com/watch?v=Th8JoIan4dg', 'Th8JoIan4dg',
   'How to Get and Evaluate Startup Ideas',
   'Jared Friedman (YC) on the most common mistakes with startup ideas, where good ones come from, and how to judge yours.'),
  (2, 'recording', 'https://www.youtube.com/watch?v=Jcuqq48CNj8', 'Jcuqq48CNj8',
   'Where Do Great Startup Ideas Come From?',
   'Dalton Caldwell and Michael Seibel (YC) on how the best founders actually stumbled onto their ideas.'),
  (3, 'recording', 'https://www.youtube.com/watch?v=GU9iT7MW0rs', 'GU9iT7MW0rs',
   'Tarpit Ideas: The Sequel',
   'YC on "tarpit" ideas: ideas that sound great and that lots of founders try, but that keep failing for reasons that are hard to see up front.'),
  (4, 'recording', 'https://www.youtube.com/watch?v=FlCWg-KkUN4', 'FlCWg-KkUN4',
   'Paul Graham on How to Get Startup Ideas',
   'A 4-minute clip: the way to get startup ideas is not to try to think of them, but to notice problems in your own life.'),
  (5, 'article', 'https://paulgraham.com/schlep.html', 'paulgraham.com/schlep.html',
   'Schlep Blindness',
   'Paul Graham on why the best problems are often the tedious, unglamorous ones everyone avoids, and why that is your opening.'),
  (6, 'article', 'https://paulgraham.com/organic.html', 'paulgraham.com/organic.html',
   'Organic Startup Ideas',
   'Paul Graham on why the strongest ideas grow out of something you yourself need, rather than something you sat down to invent.')
) AS v(ord, resource_type, file_url, match_key, title, description)
JOIN learn_modules m
  ON regexp_replace(lower(m.title), '\s+', '', 'g') = 'findingarealproblem'
CROSS JOIN src
WHERE NOT EXISTS (SELECT 1 FROM resources r WHERE r.file_url LIKE '%' || v.match_key || '%');

COMMIT;
