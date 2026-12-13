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

## Deploy (Afribase)

Two Afribase apps from this one repo. Keep **Root directory empty** for both: the build must see `packages/ui`.
Custom build commands run exactly as typed (no install step), so they start with `npm ci`.

| | web | hub |
|---|---|---|
| Domain | `www.venturebuiltclub.com` (apex redirects to www) | `hub.venturebuiltclub.com` |
| Runtime | node | node |
| Build | `npm ci && npm run build:web` | `npm ci && npm run build:hub` |
| Start | `node apps/web/.output/server/index.mjs` | `node apps/hub/.output/server/index.mjs` |
| Port / health check | 8080 / `/` | 8080 / `/` |
| Build filters (optional) | `apps/web`, `packages/ui`, `package.json`, `package-lock.json` | `apps/hub`, `packages/ui`, `package.json`, `package-lock.json` |

Runtime env vars on **both** apps (Afribase passes env vars at runtime only, which is all Nitro needs):

```
NUXT_PUBLIC_SITE_URL=https://www.venturebuiltclub.com
NUXT_PUBLIC_HUB_URL=https://hub.venturebuiltclub.com
```

DNS per domain: a TXT `_afribase-verify.<host>` record (value from the dashboard) and a CNAME from `<host>` to the app's `*.afribase.dev` hostname. TLS is automatic; on Cloudflare keep the records "DNS only".
Until `hub.venturebuiltclub.com` points at the new Hub, set `NUXT_PUBLIC_HUB_URL` to the hub app's `*.afribase.dev` address so "Log in" opens the redesign.

`npm start` at the root starts the web app, as a fallback for a deployment that still uses it.

## Not wired yet

- Forms on the site and all Hub actions (RSVP, hand-ins, posts, messages) are front-end only. Hub state is kept in `localStorage` (`composables/useHub.ts`) until the API exists.
- Hub sign-in. When auth is added, share the session cookie across subdomains with `Domain=.venturebuiltclub.com`.
- Hub people, chats and leaderboard are invented sample data (`apps/hub/data/people.ts`).
