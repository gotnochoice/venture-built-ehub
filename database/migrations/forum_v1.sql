-- Community rooms v1: open topic rooms where every member can chat.
-- Needs safety_v1.sql (for reporting). Safe to re-run.
-- The hub keeps working before this runs; the Community page just says
-- it isn't switched on yet.

BEGIN;

-- chapter_id NULL = a network-wide room (all chapters); otherwise that chapter only.
CREATE TABLE IF NOT EXISTS forum_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id UUID REFERENCES chapters(id) ON DELETE CASCADE,
  name VARCHAR(60) NOT NULL,
  description VARCHAR(200),
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_forum_rooms_chapter ON forum_rooms (chapter_id, archived);

CREATE TABLE IF NOT EXISTS forum_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES forum_rooms(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  reply_to_id UUID REFERENCES forum_messages(id) ON DELETE SET NULL,
  deleted_at TIMESTAMP,               -- removed by the sender or a moderator; kept so reports keep context
  deleted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP   -- bumped on delete; lets the chat skip unchanged polls
);
CREATE INDEX IF NOT EXISTS idx_forum_messages_room_time ON forum_messages (room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_forum_messages_room_updated ON forum_messages (room_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_forum_messages_sender_time ON forum_messages (sender_id, created_at DESC);

-- Where each member last read each room (drives the unread counts).
CREATE TABLE IF NOT EXISTS forum_reads (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES forum_rooms(id) ON DELETE CASCADE,
  last_read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, room_id)
);

-- Starter rooms, open to the whole network.
INSERT INTO forum_rooms (name, description)
SELECT v.name, v.description FROM (VALUES
  ('General', 'Anything and everything. Say hi.'),
  ('Introductions', 'Tell us who you are and what you are curious about.'),
  ('Find a co-builder', 'Looking for a technical, design or business teammate? Ask here.'),
  ('Ask for help', 'Stuck on an idea, a module or a decision? Ask the community.')
) AS v(name, description)
WHERE NOT EXISTS (SELECT 1 FROM forum_rooms r WHERE r.chapter_id IS NULL AND r.name = v.name);

COMMIT;
