-- Messaging v2: indexes for the chat list and thread views.
-- Safe to re-run. Run after messaging_v1.sql.
--
-- The conversation list asks "latest message between me and each person"
-- and "latest message in my pod", and threads load the newest 200
-- messages. These indexes let Postgres answer that by reading only those
-- rows instead of scanning every message, which keeps the 4-second chat
-- refresh cheap as the messages table grows.

CREATE INDEX IF NOT EXISTS idx_messages_dm_time  ON messages (sender_id, recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_pod_time ON messages (pod_id, created_at DESC) WHERE pod_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_connections_recipient ON connections (recipient_id, status);
CREATE INDEX IF NOT EXISTS idx_connections_requester ON connections (requester_id, status);
