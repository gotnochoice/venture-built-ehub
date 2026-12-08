# database/

Everything that touches Postgres (Supabase). **There is no application code in here, only SQL.**
Every file is safe to run again; nothing here deletes member data unless it is in `one-off/`.

| Folder | What it is | When to use it |
|---|---|---|
| `setup/` | `FULL_DATABASE_SETUP.sql`: the whole database in one commented file (tables, columns, starter content). `ALL_NEW_MIGRATIONS.sql` is an older combined file, kept for reference. | A brand-new database: run `migrations/schema.sql` first (the base `users` table), then `FULL_DATABASE_SETUP.sql`. |
| `migrations/` | One file per feature (`messaging_v1.sql`, `member_days_v1.sql`, ...). `schema.sql` and `ehub_schema.sql` are the base. | Normal day-to-day. **The admin does this for you:** Admin > Home > Setup check > "Fix it for me" runs whatever is missing, in the right order. |
| `seeds/` | Starter and demo content: learn videos, tools list, opportunities, the Cohort 1 timetable and assignments, demo accounts. | Only when you want that content. `seed_demo.sql` creates demo logins, so never run it on the live database. |
| `one-off/` | Recovery and reset scripts (`reset_members_v1.sql`, `RESTORE_MEMBERS.sql`, `FIX_COHORT1_WEEKS.sql`, `REMOVE_DEMO_ACCOUNTS.sql`, ...). | **Dangerous.** `reset_*` deletes accounts. Read the comment at the top of each file first. Never part of setup. |

## Adding a migration

1. Create `migrations/<feature>_v1.sql`. Use `CREATE TABLE IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` so it can run twice.
2. Add the new tables and columns to `EXPECTED` in `backend/ehub/schemaHealth.js`, and the file name to `FILE_ORDER` (order matters: a file must come after the files it depends on).
3. Paste the same SQL as a new numbered section at the end of `setup/FULL_DATABASE_SETUP.sql`.
4. In the code that uses it, check the table or column exists first (`hasColumns` in `backend/ehub/schemaCheck.js`), so the hub keeps working before the migration has been run.

The API reads `migrations/` from disk when an admin clicks "Fix it for me" (`vercel.json` includes `database/migrations/*.sql` in the function bundle), so keep file names and the folder stable.
