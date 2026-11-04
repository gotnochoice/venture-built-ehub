-- Security v1: slow down password guessing and sign-up spam, and make emails case-insensitive.
-- Safe to re-run. Until it runs, sign-in and sign-up work as before (just without the limits).

BEGIN;

-- One row per sign-in / sign-up / password-reset attempt. Used only to count recent tries.
CREATE TABLE IF NOT EXISTS auth_attempts (
  id BIGSERIAL PRIMARY KEY,
  kind VARCHAR(10) NOT NULL,          -- login | register | forgot
  email_key VARCHAR(255),             -- the email, lower-cased (NULL if none given)
  ip VARCHAR(64),
  ok BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_auth_attempts_email ON auth_attempts (kind, email_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_attempts_ip ON auth_attempts (kind, ip, created_at DESC);

-- "Ada@x.com" and "ada@x.com" are the same person: look emails up in lower case, quickly.
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));

COMMIT;
