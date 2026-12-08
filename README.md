# Venture Built eHub

The members-only learning hub for Venture Built: the Cohort programme (12 weeks, sessions, assignments, scoring), the open Club learning path, and the community around them. Live at hub.venturebuiltclub.com.

**Stack:** static front end (`frontend/`) + one Vercel serverless API (`api/`, `lib/`) + Postgres on Supabase. No build step.

## Start here
| I want to... | Read |
|---|---|
| Understand how the repo is laid out and how the API works | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |
| Set up or change the database | [`database/README.md`](database/README.md) |
| Run it on my machine | "Running it locally" in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |
| Set up email / push alerts | [`docs/EMAIL_SETUP.md`](docs/EMAIL_SETUP.md), [`docs/PHONE_ALERTS.md`](docs/PHONE_ALERTS.md) |
| Know the security rules | [`docs/SECURITY.md`](docs/SECURITY.md) |
| See the product spec and roadmap | [`docs/EHUB_SPEC.md`](docs/EHUB_SPEC.md), [`docs/HUB_ROADMAP.md`](docs/HUB_ROADMAP.md), [`docs/EHUB_REVIEW.md`](docs/EHUB_REVIEW.md) |

## Folders
```
frontend/            the member app (index.html) and the admin app (admin/), plus icons, manifest and service worker
api/                 serverless entry points (one catch-all router at api/v1)
lib/                 all server code
database/            all SQL: setup/, migrations/, seeds/, one-off/
docs/                specs and guides
```

## Before you ship a change
- Every new feature must keep working before its SQL has run (check the table or column first).
- New SQL goes in `database/migrations/` and is registered in `lib/ehub/schemaHealth.js` (see `database/README.md`).
- Never run anything from `database/one-off/` on the live database without reading its header.
