-- Hub settings v1: small on/off switches an admin can flip. Safe to re-run.
-- First use: "Leaderboard ranking". Until this runs the leaderboard shows everyone with no ranking.

CREATE TABLE IF NOT EXISTS hub_settings (
  key VARCHAR(60) PRIMARY KEY,
  value JSONB,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL
);
