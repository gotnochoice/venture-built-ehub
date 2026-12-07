-- Day streak v1: remember each day a member opened the hub, so simply showing up keeps a streak alive.
-- One row per member per day (Lagos date). Safe to run again.
-- Until it runs, streaks still work from what members do (Builder Log, lessons, check-ins, hand-ins); opening the hub just doesn't count yet.

CREATE TABLE IF NOT EXISTS member_days (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  PRIMARY KEY (user_id, day)
);
