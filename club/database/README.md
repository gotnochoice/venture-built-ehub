# database/

SQL for the Supabase Postgres database. Run it in the Supabase SQL Editor.

- `schema.sql`: the base tables (users, profiles, events, applications ...). This is the same base the hub (`venture-built-ehub`) builds on.
- `migrations-cohort-pick.sql`: a later change (cohort choice on applications).
- `combined-schema.sql`: all of the above in one idempotent file, safe to run again. Use this for a quick sync.

The hub repo has its own `database/` folder with its own migrations; both apply to the same database.
