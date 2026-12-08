-- Consent v1: remember when each member accepted the Privacy Notice, and which version.
-- Safe to re-run. Until it runs, sign-up still requires the tick box but nothing is recorded.

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_accepted_at TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_version VARCHAR(20);

COMMIT;
