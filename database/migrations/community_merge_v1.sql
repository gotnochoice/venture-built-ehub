-- Community + Club merge v1. Safe to re-run.
--
-- The Club is now the one open track: everyone who was in the Community is moved into it (admin: All members,
-- "Move Community into the Club"), and new sign-ups join it straight away.
--
--   community_merge_log   who was moved, their old role, and whether a Club membership was created for them.
--                         Lets the move be undone (database/one-off/undo_community_merge.sql).
--   leaderboard_optin     a member's own choice to be shown on the Club leaderboard. People moved across start
--                         hidden (opted_in = false) and can switch themselves on from the Leaderboard page.
--                         Anyone with no row here is shown, as before.

CREATE TABLE IF NOT EXISTS community_merge_log (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  chapter_id UUID,
  previous_role VARCHAR(30),
  made_membership BOOLEAN NOT NULL DEFAULT false,
  moved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  moved_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leaderboard_optin (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  opted_in BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
