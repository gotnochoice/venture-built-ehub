-- Learn: a "How Startups Work" starting module, for the Club and the Community (people who are new to all of this).
--
-- It collects the beginner videos added in learn_videos_v4.sql (what a startup is, startup versus small business, how venture
-- capital, angels and accelerators work, the funding stages, and the African and Nigerian startup ecosystem) into one first
-- module, so they are the first thing a new member sees instead of being spread across other modules.
--
--   * Creates the module "How Startups Work" as Module 1. The other modules move down by one number
--     (their order and their videos do not change; the first module simply becomes Module 2, and so on).
--   * Moves the beginner videos into it. The co-founder, CEO and fundraising-mechanics videos stay where they are.
--   * Safe to run again: if the module already exists it only makes sure the videos are in it.
--   * Run learn_videos_v4.sql first (a video that is not in the library yet is simply skipped).
--   * Nothing is posted and nobody is emailed. Progress that members already made (videos marked as watched) is kept.

DO $$
DECLARE
  v_mod UUID;
  v_moved INT;
BEGIN
  SELECT id INTO v_mod FROM learn_modules WHERE lower(trim(title)) = 'how startups work' LIMIT 1;
  IF v_mod IS NULL THEN
    UPDATE learn_modules SET module_number = module_number + 1;
    INSERT INTO learn_modules (module_number, title, description)
      VALUES (1, 'How Startups Work',
              'Start here if the startup world is new to you: what a startup is, how it differs from a small business, who the investors are, and how the startup scene in Africa works.')
      RETURNING id INTO v_mod;
  END IF;

  UPDATE resources SET learn_module_id = v_mod
   WHERE learn_module_id IS DISTINCT FROM v_mod
     AND file_url ~ '(k26DOtwPN7s|xhnBYdJ2fK8|8Pi-FVQ0RL8|g1WG4D0Aiek|O5KCB2p6SB8|wH3TKpALlw4|u8fDxtfw9RI|a4aUX5u90oA|ZEcg1X_ErN0|ziO3L124M2I|8DVKKMte3M4|5GXx5c53c5s|78Zxx3o55PM|D81y-kh11oI|4aZDNO7c8Z8|iu_r3CF6Mz0|ab1X1DEdxIo|2e3qXws-LS4)';
  GET DIAGNOSTICS v_moved = ROW_COUNT;
  RAISE NOTICE 'Moved % videos into "How Startups Work".', v_moved;
END $$;

-- Check afterwards: the new module first, with its videos
-- SELECT m.module_number, m.title, COUNT(r.id) AS items
-- FROM learn_modules m LEFT JOIN resources r ON r.learn_module_id = m.id
-- GROUP BY m.id ORDER BY m.module_number;
