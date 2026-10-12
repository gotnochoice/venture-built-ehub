# Venture Built Club — eHub

The platform layer of Venture Built Club: a curriculum-first learning hub (12-week program, weekly deliverables, cohort review, Grand Pitch) with a community layer wrapped around it.

This repo was split out from [`venture-built-club`](https://github.com/gotnochoice/Venture-Built-Club) (the marketing site) so the hub can grow independently — its own deploy cadence, its own Vercel serverless function budget, its own framework choices — without fighting the marketing site for resources.

## What's here

This starts as the **baseline UI + auth layer** carried over from the marketing site's old `/portal` page, not a finished product:

- `index.html` — login/register screen plus a portal shell (Dashboard, Member Directory, Events & Sessions, Resources, Co-Builders, Progress Track). Everything except login/register is currently **static mock data** — nothing but auth is wired to the database yet.
- `api/auth/login.js`, `api/auth/register.js` — working JWT auth against the `users` table.
- `api/events/list.js` — a working events-list endpoint, not yet called from the UI.
- `api/upload.js` — file upload via Vercel Blob (will be needed for assignment submissions, pitch decks, etc.).
- `lib/auth.js`, `lib/db.js` — shared helpers (JWT, bcrypt, CORS, Postgres pool).
- `backend/schema.sql` — the **existing** schema, copied as reference. It already has `users`, `profiles`, `events`, `event_rsvps`, `resources`, `co_builder_requests`, `progress_items`, `user_progress`, `grants`, `alumni_profiles` — a flat "5 pillars" model that predates the curriculum-first redesign below and will need an explicit migrate-or-replace decision, not a silent rewrite.
- `docs/EHUB_SPEC.md` — the product/data-model handoff from Victor (Head of Platforms).
- `docs/EHUB_REVIEW.md` — an initial review of that spec against this codebase, including the one hard blocker that needs resolving before Phase 1 starts.

## Database

Shares the **same Supabase/Postgres instance** as the marketing site, so `users` stays one table and a login works across both properties. Set `DATABASE_URL` and `JWT_SECRET` in `.env.local` (see `.env.local.example`) to the same values the marketing site uses.

## Before writing any Phase 1 code

Read `docs/EHUB_REVIEW.md` first — specifically the Vercel function-count ceiling and the existing-schema migration question. Both reshape the implementation plan and should be settled, not discovered mid-build.
