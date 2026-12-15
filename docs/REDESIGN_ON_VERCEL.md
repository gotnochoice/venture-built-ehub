# The redesigned Hub on Vercel

The redesign (`redesign/apps/hub`, a Nuxt app) is **a second Vercel project** next to the existing one. The existing project
keeps the API (`api/`, `backend/`) and the current Hub. The new project is only the new screens, and it talks to the same API
and the same database, so people, logins and data are shared.

Do it on a **test address first**, and only move `hub.venturebuiltclub.com` once the checklist at the bottom is done.

## 1. Create the project (about 5 minutes)

1. Vercel → **Add New → Project** → pick the `venture-built-ehub` repo (the same one).
2. **Root Directory:** `redesign/apps/hub`. Leave **"Include source files outside of the Root Directory"** switched ON (it needs `redesign/packages/ui`).
3. Framework: Nuxt (detected). Install and build commands come from `redesign/apps/hub/vercel.json` in the repo, so leave them alone.
4. **Environment variables** (Production):
   - `NUXT_EHUB_API` = `https://hub.venturebuiltclub.com/api` (the existing project, which holds the API).
   - `NUXT_PUBLIC_SITE_URL` = `https://www.venturebuiltclub.com`
   - `NUXT_PUBLIC_HUB_URL` = the new project's address (set it once you know it).
5. Deploy. Open the address Vercel gives you (like `venture-built-hub.vercel.app`). If Vercel shows its own login page, go to
   **Settings → Deployment Protection** and turn it off for Production.
6. Sign in with a real account. It uses the same accounts and password as today.

## 2. What the redesign does not have yet (do these before moving the real address)

Found by reading the code on 15 Dec 2026. Each one is something people use today on `hub.venturebuiltclub.com`:

- **Admin console.** The redesign has no `/admin`. Admins would lose it. (Fix: pass `/admin` through to the existing project.)
- **Email links.** Confirm-your-email and reset-your-password links open `/?verify=` and `/?reset=`. The redesign's login page does not handle them yet.
- **Co-founder invite links** (`?cofounder=`) and **friend invite links** (`?ref=`).
- **Sign in with Google** (`docs/GOOGLE_SIGNIN.md`) exists only in the current Hub.
- **The Claude connector** (`/mcp`, `/oauth/*`, `/.well-known/*`) and **phone alerts** (`/sw.js`) are served by the existing project.
- **Attendance QR scan page** and the other features added since the redesign started (file reader, Club board, pitch cards) are in the admin or current Hub.

## 3. Moving the real address later

Only when section 2 is done and tested on the test address: in the **new** project add the domain `hub.venturebuiltclub.com`, and first give the
**existing** project another address for the API (for example `api.venturebuiltclub.com`) and change `NUXT_EHUB_API` to it. Do it at a quiet time,
and keep the old project as is so you can switch back in minutes.
