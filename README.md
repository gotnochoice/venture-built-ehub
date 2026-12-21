# Venture Built eHub

The members-only learning hub for Venture Built: the Cohort programme (12 weeks, sessions, assignments, scoring), the open Club learning path, and the community around them. Live at hub.venturebuiltclub.com.

**Stack:** static front end (`frontend/`) + one Vercel serverless API (`api/` + `backend/`) + Postgres on Supabase. No build step.

## This is a monorepo

This repo also holds the public marketing site and application forms (venturebuiltclub.com), self-contained under [`club/`](club/README.md) — its own `site/`, `api/`, `lib/`, `database/`, independent of everything above. They're two separate Vercel projects pointed at this one repo:

| Project | Root Directory (Vercel setting) | Domain |
|---|---|---|
| eHub (this one) | `/` (default) | hub.venturebuiltclub.com |
| Marketing site redesign (`vbc-web`) | `redesign` | www.venturebuiltclub.com + apex — static Nuxt from `redesign/vercel.json`; its form POSTs and the pages not redesigned yet are proxied to `venture-built-club.vercel.app` |
| Club API & legacy pages (`venture-built-club`) | `club` | keeps the application API, tracker and admin; reachable through the redesign's proxies, and its stable fallback URL is `https://venture-built-club.vercel.app` |

Nothing above changes for the eHub project — it keeps deploying from the repo root exactly as before. The club site's Vercel project needs its Git connection repointed at this repo with **Root Directory set to `club`** (Project Settings → General → Root Directory) so it only builds and deploys `club/`, independently of eHub. See [`club/README.md`](club/README.md) for that project's own docs.

## How it fits together
```
  FRONT END                 BACK END                                  DATA
  (what people see)         (the server, no screens)                  (where it is stored)

 ┌──────────────┐        ┌──────────┐        ┌────────────┐        ┌─────────────┐
 │  frontend/   │ asks   │  api/    │ hands  │  backend/  │ reads  │  database/  │
 │  member app  │ ─────► │  front   │ over   │  the real  │ and    │  SQL for    │
 │  admin panel │        │  door    │ ─────► │  logic     │ writes │  Supabase   │
 │              │ ◄───── │          │ ◄───── │            │ ─────► │  (Postgres) │
 └──────────────┘ answer └──────────┘        └────────────┘        └─────────────┘
                          └────── api/ + backend/ together = the BACK END ──────┘
   docs/ explains all of it (guides, spec, security, set-up)
```
- **Front end** = `frontend/`. Pages and buttons; no secrets, no database access.
- **Back end** = `backend/` (all the rules, scoring, email, database queries) + `api/` (its front door: Vercel only runs server functions from a folder called `api`, so it cannot live inside `backend/`).
- **Data** = `database/` (the SQL) running on Supabase.

## Start here
| I want to... | Read |
|---|---|
| Understand how the repo is laid out and how the API works | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |
| Set up or change the database | [`database/README.md`](database/README.md) |
| Run it on my machine (and what the `.env` file needs) | [`docs/LOCAL_SETUP.md`](docs/LOCAL_SETUP.md) |
| Set up email / push alerts | [`docs/EMAIL_SETUP.md`](docs/EMAIL_SETUP.md), [`docs/PHONE_ALERTS.md`](docs/PHONE_ALERTS.md) |
| Know the security rules | [`docs/SECURITY.md`](docs/SECURITY.md) |
| See the product spec and roadmap | [`docs/EHUB_SPEC.md`](docs/EHUB_SPEC.md), [`docs/HUB_ROADMAP.md`](docs/HUB_ROADMAP.md), [`docs/EHUB_REVIEW.md`](docs/EHUB_REVIEW.md) |

## Folders
```
frontend/            the member app (index.html) and the admin app (admin/), plus icons, manifest and service worker
api/                 serverless entry points (one catch-all router at api/v1)
backend/             all server code
database/            all SQL: setup/, migrations/, seeds/, one-off/
docs/                specs and guides
```

## Before you ship a change
- Every new feature must keep working before its SQL has run (check the table or column first).
- New SQL goes in `database/migrations/` and is registered in `backend/ehub/schemaHealth.js` (see `database/README.md`).
- Never run anything from `database/one-off/` on the live database without reading its header.
