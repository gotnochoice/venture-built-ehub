# Architecture and where things live

The eHub is a members-only learning hub for Venture Built (hub.venturebuiltclub.com). The Hub is the Nuxt app in `redesign/apps/hub`, built to static pages at deploy time; the serverless API, Postgres on Supabase and repo layout are unchanged. Only the API has runtime server code — the front end is static after its build.

```
venture-built-ehub/
├── redesign/apps/hub/    The member Hub (Nuxt 3, generated to static at deploy; the admin app is copied in from frontend/admin by scripts/build-frontend.sh)
├── redesign/apps/web/    The marketing-site redesign (served by the vbc-web Vercel project; see redesign/README.md)
├── frontend/             The legacy front end kept for `frontend/admin` (no build step) and favicons the build copies
├── club/                 The live application API, tracker and admin for the marketing site (its own Vercel project)
├── api/                  Vercel serverless entry points: the back end's front door (see below)
├── backend/                  All server code (auth, db, email, push, and the feature modules in backend/ehub/)
├── database/             All SQL (see database/README.md)
├── docs/                 Specs, decisions, set-up guides
├── vercel.json           Hub build command, headers, redirects/rewrites, the daily cron, function bundle settings
└── package.json          Root scripts the Vercel builds call
```

## Frontend and API are separate
`vercel.json` builds the Hub's static pages (`npm run build:frontend` → `redesign/apps/hub/.output/public`) and serves them on hub.venturebuiltclub.com, while the root `api/` folder is still deployed as serverless functions on the same origin. `api/` must stay at the project root: Vercel only looks for functions there. That is why the back end is two folders: `api/` (entry points) and `backend/` (everything they call).

## The API: one function, many modules
`api/v1/[...route].js` is the **only** eHub function (the free plan caps a project at 12). It reads `/api/v1/<resource>/<id>/<action>` and hands the request to a module in `backend/ehub/`. To add an endpoint: write `backend/ehub/<thing>.js` that exports `handle(req, res)`, then register it in the router's resource map. Other entry points: `api/auth/*` (login, register, forgot/reset password, verify email), `api/cron/digest.js` (daily email, scheduled in `vercel.json`), `api/upload.js` (file upload to Vercel Blob), `api/mcp.js` (the Claude connector, `backend/mcp/`).

> **Deployment quirk:** on the current Vercel build, the routing only ever reaches the function at `/api/v1/<one-segment>` — a path with an id or sub-action (`/api/v1/forum/<id>`) misses at the edge with a bare 404, on every deployment since the redesign cutover. Keep member-facing calls single-segment and carry ids as query params (see `forum.js` DELETE, which accepts both); path ids still work anywhere the platform routing lets them through.

## `backend/` map
| File or folder | What it does |
|---|---|
| `backend/auth.js`, `backend/ehub/access.js` | JWT login helpers; role and chapter checks (`requireAuth`, `requireRole`, `canActOnChapter`) used by every handler |
| `backend/db.js`, `backend/pgTime.js` | Postgres pool; time helpers (Lagos dates) |
| `backend/email.js`, `backend/push.js`, `backend/ratelimit.js` | Email via Resend, web push, rate limits |
| `backend/ehub/cohorts, weeks, sessions, assignments, submissions, reviews, attendance, rsvps` | The Cohort programme: weeks, live sessions, hand-ins, marking, attendance |
| `backend/ehub/scoring.js`, `leaderboard.js`, `streak.js`, `badges.js` | Cohort scoring (all weights in one `WEIGHTS` object), the leaderboard, day streaks, badges |
| `backend/ehub/learn.js`, `lessons.js`, `clubPath.js`, `reader.js` | The Club learning path and lessons |
| `backend/ehub/memberships.js`, `members.js`, `users.js`, `profile.js`, `directory.js`, `connections.js` | Who is in which group (Community / Club / Cohort), admin member lists and the email list export, profiles |
| `backend/ehub/cohortob.js`, `onboardingGate.js` | The onboarding checklist |
| `backend/ehub/forum.js`, `messages.js`, `announcements.js`, `notifications.js` | Rooms, direct messages, announcements, in-app alerts |
| `backend/ehub/opportunities.js`, `investors.js`, `partners.js`, `cofounders.js`, `cobuild.js`, `projects.js`, `tools.js` | Opportunities, investor and mentor access, co-founder board, projects, tools |
| `backend/ehub/schemaHealth.js`, `schemaCheck.js` | The admin "Setup check" and "Fix it for me": which tables and columns should exist, and which SQL file adds them |

## Roles
`super_admin`, `chapter_admin` (own chapter only), `cohort_member`, `club_member`, `community_member`, plus `investor` and `mentor` (limited view). The Club is open to everyone and new sign-ups join it automatically; `community_member` now only means someone who left the Club (see `docs/COMMUNITY_CLUB_MERGE.md`). Cohort members whose cohort requires the checklist can only reach the checklist until it is done.

## Conventions worth keeping
- **Graceful before migration.** New features check that their table or column exists and quietly do nothing until the SQL has run, so a deploy never breaks the live hub.
- **Every number that drives scoring lives in `WEIGHTS`** in `backend/ehub/scoring.js`.
- **Dates for members are Lagos dates** (Africa/Lagos), not UTC.
- Admins see the real database reason in error messages; members see a plain message.

## Running it locally
Full steps, including the `.env.local` values and a test database: [`LOCAL_SETUP.md`](LOCAL_SETUP.md). In short:
1. `npm install`
2. Copy `.env.local.example` to `.env.local` and fill it in (a Postgres URL and a JWT secret are the minimum).
3. Create the database: run `database/migrations/schema.sql`, then `database/setup/FULL_DATABASE_SETUP.sql`.
4. `npm run dev` (this is `vercel dev`, which serves the pages and the API together).

## Deploying
Push to `main`; Vercel deploys it. Run Admin > Home > Setup check > "Fix it for me" after a release that added a migration. After a deploy, members may need a hard refresh (Ctrl+Shift+R) because of the service worker.

## Environment variables
`DATABASE_URL`, `JWT_SECRET` (required). `SITE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DAILY_CAP` (email). `CRON_SECRET` (protects the daily cron). `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (push). `WHATSAPP_COMMUNITY_URL`. `MCP_ENABLED`, `MCP_EXTRA_REDIRECTS`, `MCP_REVOKE_BEFORE` (Claude connector). `READER_ALLOW_HTTP`, `READER_ALLOW_LOCAL` (document reader, local testing only).
