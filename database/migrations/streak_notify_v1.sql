-- Run once in the Supabase SQL Editor (safe to run more than once).
-- Lets the daily cron remember, per member: the highest day-streak milestone
-- (7/30/60/100) they've already been celebrated for, and the last day they
-- were sent a "your streak ends today" push - so neither fires twice.
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_milestone_seen INT DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_risk_notified_on DATE;
