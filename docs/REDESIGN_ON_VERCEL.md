# The redesigned Hub on Vercel

The redesign (`redesign/apps/hub`, a Nuxt app) is the hub at hub.venturebuiltclub.com. It runs from the **same, single
Vercel project** as the API:

- `vercel.json` → `buildCommand: npm run build:frontend` runs `scripts/build-frontend.sh`, which generates the Nuxt app as
  static pages into `redesign/apps/hub/.output/public` (the `outputDirectory`).
- The API is unchanged: the files in `api/` are Vercel functions on the same domain, so `/api/...` just works.
- The Claude connector rewrites (`/mcp`, `/oauth/*`, `/.well-known/*`), the daily digest cron and the security headers stay
  in `vercel.json`. Every other path falls through to the app (`/(.*)` → `/index.html`).

Environment variables are the same as before (`DATABASE_URL`, `JWT_SECRET`, `CRON_SECRET`, `RESEND_API_KEY`,
`BLOB_READ_WRITE_TOKEN`, and `GOOGLE_CLIENT_ID` to show "Sign in with Google").

## If a deploy goes wrong

Vercel → Deployments → open the last good one → **Promote**. It's instant. Then revert the bad commit on `main`.

## Pages the redesign gained from the old Hub (16 Dec 2026)

| Link people get | Page |
|---|---|
| Create an account | `/join` (student, mentor or employer; co-founder invites with `?cofounder=`; friend invites with `?ref=`) |
| Forgot password | `/forgot`, then the email link `/?reset=...` opens `/reset` |
| Confirm your email | the email link `/?verify=...` opens `/verify` |
| Attendance QR on the projector | `/?checkin=...&k=...` opens `/checkin` (logs in first if needed, then comes back) |
| Sign in with Google | on `/login` and `/join`, only when `GOOGLE_CLIENT_ID` is set (`docs/GOOGLE_SIGNIN.md`) |

All of them were tested end to end against a copy of the database before going live.

## Working on it locally

```bash
npm ci && npm run api
```

In a second window:

```bash
cd redesign && npm ci && npm run dev:hub
```

The hub's dev server passes `/api` to the local API on port 3010 (`server/api/[...path].ts`).
