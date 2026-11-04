# Venture Built Club — eHub

The platform layer of Venture Built Club: a curriculum-first learning hub (12-week program, weekly deliverables, cohort review, Grand Pitch) with a community layer wrapped around it.

This repo was split out from [`venture-built-club`](https://github.com/gotnochoice/Venture-Built-Club) (the marketing site) so the hub can grow independently — its own deploy cadence, its own Vercel serverless function budget, its own framework choices — without fighting the marketing site for resources.

## What's here

### Carried over from the marketing site's old `/portal`
- `index.html` — login/register screen plus a portal shell (Dashboard, Member Directory, Events & Sessions, Resources, Co-Builders, Progress Track). Everything except login/register is still **static mock data** — not yet wired to the new eHub tables below. Rebuilding this against real data is the next piece of work.
- `api/events/list.js` — a working events-list endpoint (old schema), not yet called from the UI.
- `api/upload.js` — file upload via Vercel Blob. Will be reused for assignment submissions and pitch decks.
- `lib/auth.js`, `lib/db.js` — shared helpers (JWT, bcrypt, CORS, Postgres pool).
- `backend/schema.sql` — the **existing** marketing-site schema, copied as reference. Left untouched on purpose — see `docs/EHUB_REVIEW.md` for why.

### New for the eHub (Phase 1, first slice)
- `backend/ehub_schema.sql` — additive migration: `universities`, `chapters`, `cohorts`, `curriculum_weeks` (the master template, pre-seeded with Victor's 12 weeks + Grand Pitch), `weeks` (a cohort's cloned copy), `sessions`, `rsvps`, `attendance`, `assignments`, `ventures`, `venture_members`, `submissions`, `reviews`, `memberships`, `connections`, and the Phase-3 `pitch_entries`/`pitch_scores`. Also adds a nullable `chapter_id` to `users`. Idempotent — safe to re-run.
- `api/v1/[...route].js` — **the only new serverless function.** A single catch-all router (`/api/v1/<resource>/<id>/<action>`) that every current and future eHub resource dispatches through, so the project never needs a new function file per feature and stays nowhere near Vercel's 12-function cap. See the comment at the top of the file for why.
- `lib/ehub/access.js` — role/chapter-scoping helpers (`requireAuth`, `requireRole`, `canActOnChapter`) used by every resource handler.
- `lib/ehub/chapters.js` — `GET /api/v1/chapters` (list, any logged-in user), `POST /api/v1/chapters` (create, super_admin only).
- `lib/ehub/cohorts.js` — `GET /api/v1/cohorts?chapterId=`, `POST /api/v1/cohorts` (chapter_admin of that chapter, or super_admin), `POST /api/v1/cohorts/:id/clone-curriculum` (clones the master template into that cohort's `weeks`).
- `lib/ehub/weeks.js` — `GET /api/v1/weeks?cohortId=` (the roadmap), `GET /api/v1/weeks/:id` (one week's detail, including its assignments and sessions).
- `api/auth/login.js` / `register.js` — updated to put `role` and `chapterId` in the JWT, since the eHub's access checks need both.
- `docs/EHUB_SPEC.md` — the product/data-model handoff from Victor (Head of Platforms).
- `docs/EHUB_REVIEW.md` — a review of that spec against this codebase, including the two decisions that shaped the above (function-count architecture, schema migration).

This covers the first vertical slice of Phase 1: **a super admin can create a chapter, create a cohort under it, and clone the 12-week curriculum into that cohort** (Phase 1's first acceptance criterion). Still to build: student admission/membership, sessions + RSVP + QR attendance, assignments + submissions + the admin review queue, and rebuilding `index.html`'s dashboard against real data instead of mock HTML.

## Database

Shares the **same Supabase/Postgres instance** as the marketing site, so `users` stays one table and a login works across both properties. Set `DATABASE_URL` and `JWT_SECRET` in `.env.local` (see `.env.local.example`) to the same values the marketing site uses, then run `backend/ehub_schema.sql` once against it.

To try the eHub without registering a real account first, run `backend/seed_demo.sql` after that — it creates a demo chapter + cohort (curriculum already cloned in) and two logins: `admin@venturebuilt.club` / `Admin123!` (super_admin) and `student@venturebuilt.club` / `Student123!` (pre-admitted cohort member). Safe to re-run; change or delete those two accounts before real members start signing up on the same database.

## Before writing any more Phase 1 code

Read `docs/EHUB_REVIEW.md` if you haven't — the function-count and schema-migration decisions it covers are already reflected above, but the reasoning matters for whatever gets built next.

Security notes: see `docs/SECURITY.md`. Email setup: see `docs/EMAIL_SETUP.md`. Clean-start scripts: `backend/reset_members_v1.sql`, `backend/reset_content_v1.sql`.
