-- Takes the speaker names out of the session titles for now (for example "..., with Dolapo Oni" becomes "...").
-- Only touches sessions whose title contains ", with ". Safe to run again. Nothing else changes.
-- To put a name back later, use Edit on that session in Weekly plan & sessions.
UPDATE sessions
   SET title = regexp_replace(title, ',\s*with\s+.*$', '')
 WHERE title ~ ',\s*with\s+';

-- Check afterwards (should return no rows):
-- SELECT title FROM sessions WHERE title ~ ',\s*with\s+';
