# venturebuilt

Redesign of [venturebuiltclub.com](https://www.venturebuiltclub.com) and its member Hub, in one repo.

```
apps/
  web/   public site      -> www.venturebuiltclub.com   (Nuxt 3, SSR)
  hub/   member Hub       -> hub.venturebuiltclub.com   (Nuxt 3, client-side, noindex)
packages/
  ui/    shared Nuxt layer: brand CSS tokens, logo, CtaLink, investor + problem content
```

Both apps `extends` the `packages/ui` layer, so colours, fonts and shared content live in one place.

## Develop

```bash
npm install
npm run dev:web   # http://localhost:3300
npm run dev:hub   # http://localhost:3301
```

## Deploy (Vercel)

One Vercel project serves everything from this repo root (`vercel.json` drives it):

- **Hub front-end**: `buildCommand` runs `npm ci --prefix redesign && npm run generate:hub --prefix redesign`, then copies `frontend/admin` (the admin app, which has no redesign yet) and `frontend/images/favicon` into the Hub's static output. `outputDirectory` is `redesign/apps/hub/.output/public`.
- **API**: the serverless functions under `api/` keep deploying from the repo root, on the same origin as the Hub. The Hub calls `/api/...` directly (`useApi.ts`), so no CORS or `NUXT_EHUB_API` is needed.
- **SPA fallback**: a catch-all rewrite (`/(.*)` → `/index.html`) keeps every route working on refresh; Vercel checks the filesystem first, so `/api/*`, `/admin/`, `/sw.js` and assets all still win.
- **Build environment variables**: `NUXT_PUBLIC_SITE_URL=https://www.venturebuiltclub.com` (the "Main website" link in the sidebar reads it at build time). Without it the link points at localhost.
- **Service worker**: `apps/hub/public/sw.js` is the phone-alert worker (copied from the old app); it caches no pages, so it cannot serve stale versions.
- `apps/web` (the marketing-site redesign) is not deployed yet. Afribase is no longer part of the plan.

## Not wired yet

- Forms on the site and all Hub actions (RSVP, hand-ins, posts, messages) are front-end only. Hub state is kept in `localStorage` (`composables/useHub.ts`) until the API exists.
- Hub sign-in. When auth is added, share the session cookie across subdomains with `Domain=.venturebuiltclub.com`.
- Hub people, chats and leaderboard are invented sample data (`apps/hub/data/people.ts`).
