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

## The marketing-site redesign (`apps/web`)

A second Vercel project deploys it with **Root Directory set to `redesign`**; `redesign/vercel.json` drives it (static Nuxt `generate`, output at `apps/web/.output/public`). Its forms POST to the same live application pipeline — the club site's API (`club/api/*`) — proxied same-origin by the rewrites in `redesign/vercel.json`, so no CORS and no code in `club/` changes. Pages the redesign doesn't have yet (`/about`, `/how-it-works`, `/resources`, `/brand`, `/mentor`, `/founders`, `/tracker`, `/admin`) are proxied to the live site so no live address breaks.

Going live, in order:

1. Create the Vercel project (name it `vbc-web`, or similar), Root Directory = `redesign`, from the same repo. Its build settings come from `redesign/vercel.json`.
2. Point it at a staging/preview URL first and click through all five forms (Cohort `/apply`, Club `/apply/club`, mentor, team, partners) plus a CV upload.
3. Cutover: move `www.venturebuiltclub.com` from the club project to the new project. Instant, reversible.
4. After cutover, the proxy destinations in `redesign/vercel.json` point at the club project's stable fallback (`https://venture-built-club.vercel.app`). Bump this **before** the domain move — once `www` starts serving the redesign, rewriting to `www` would target vbc-web itself and loop. The club project keeps running for its admin and any pages still proxied.

## Not wired yet

- Hub push alerts: `apps/hub/public/sw.js` ships but the redesigned Hub doesn't register the service worker yet, so the phone-alert flow is inactive (see the proposal's scan notes).
- Hub sign-in. When auth is added, share the session cookie across subdomains with `Domain=.venturebuiltclub.com`.
