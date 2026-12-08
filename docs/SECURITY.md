# Security notes (Venture Built eHub)

Last reviewed: 4 Nov 2026. This is an engineering review plus automated tests, not a professional
penetration test. Get one before opening the hub to the public at scale or to under-18s in bulk.

## What is in place
- **Sign-in:** passwords hashed with bcrypt; 5 wrong tries per email (or 20 per address) locks sign-in for
  15 minutes; emails are case-insensitive; logins last 7 days (`backend/auth.js`); suspended accounts are refused on
  every request. Sign-up is checked on the server (email format, password length, consent) and limited to
  10 accounts an hour per address.
- **Password reset / email confirmation:** one-use links that expire (1 hour / 48 hours), only a hash of the
  secret is stored, the answer never reveals whether an email has an account (`api/auth/*`, `backend/email.js`).
- **Every API route refuses strangers (401)**; admin-only routes refuse members (403); admins are limited to their
  own chapter; cohort sessions and meeting links need cohort membership; a member's journal is private to them
  and their admins.
- **Privacy:** hide-from-directory, private profile, request limits and two-way blocking are enforced on the
  server in the directory, search, profiles, projects, requests, Community and leaderboard.
- **Text from members can't run code:** `escapeHtml` escapes quotes (so a name cannot add attributes), links and
  images from data are limited to http(s)/https, uploaded-file and journal links are validated on the server.
  Tested by feeding hostile text through every screen of the hub and admin panel.
- **Abuse limits:** Community 20 posts a minute, direct messages 30 a minute, 20 connection requests a day,
  reports 10 a day, uploads checked by file signature and size.
- **Headers** (`vercel.json`): no framing from other sites, no content-type sniffing, strict referrer policy,
  camera/microphone/location off, API responses not cached.
- **Dependencies:** `nodemailer` and `uuid` removed. `npm audit` still flags `@vercel/blob`'s own dependencies
  (zod, undici); they sit in Vercel's library and affect features we don't use.

## Things only the site owner can check
1. **Demo accounts.** `database/seeds/seed_demo.sql` creates `admin@venturebuilt.club` / `student@venturebuilt.club`
   with passwords printed in the file. They must not exist on the live site. `database/one-off/reset_members_v1.sql`
   removes them (and refuses to keep them).
2. **`JWT_SECRET`** in Vercel should be a long random value (32+ characters). Changing it signs everyone out.
3. **Row-level security** on the database: run `database/migrations/rls_v1.sql` (the hub is unaffected).
4. **Backups.** Confirm Supabase backups are on; the reset scripts also copy data to a backup schema first.
5. **Admin accounts** are protected by a password only (no two-step sign-in yet). Use strong, unique passwords.

## Known limits
- Sign-in tokens are kept in the browser's local storage (normal for this design, but they are the prize if a
  script-injection bug is ever found; hence the testing above).
- Locking an account after wrong tries lets someone annoy a specific person by guessing; the lock lasts 15 minutes.
- There is no virus scanning of uploaded PDFs, and no automatic moderation of text or images.
