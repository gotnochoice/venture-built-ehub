# Venture Built Club: public website

The marketing and application site for Venture Built Club (Obafemi Awolowo University): the homepage, the Cohort and Club application forms, mentor / investor / partner pages, and a small admin for reviewing applications.

> This folder lives inside the `venture-built-ehub` repo (see the root [README](../README.md)) but deploys as its own, separate Vercel project — set that project's Root Directory to `club`. The members-only learning hub (hub.venturebuiltclub.com) is everything *outside* this folder. The two share one Supabase database, so one login works on both. `/portal` here redirects to the hub.

**Stack:** plain HTML, CSS and JavaScript (no build step) + Vercel serverless functions + Postgres on Supabase.

## Folders
```
site/       everything the browser loads: one folder per page (about/, apply/, mentor/ ...), images/, site-config.js
api/        serverless functions (application forms, admin, tracker, file upload)
lib/        code the functions share (database, login, email)
database/   SQL for Supabase (schema.sql is the base; combined-schema.sql is everything in one file)
docs/       DEPLOYMENT.md: how to deploy and set it up
legacy/     an old Express server that is no longer used (see legacy/README.md)
vercel.json routes and redirects; "outputDirectory": "site" tells Vercel to serve the site/ folder
```
`api/` has to stay at the top level of this folder: with the project's Root Directory set to `club`, Vercel only looks for functions at `club/api/`.

## Common jobs
| I want to... | Do this |
|---|---|
| Open or close applications, change homepage buttons | Edit `site/site-config.js` (true/false switches, no HTML changes) |
| Change a page's text | Edit `site/<page>/index.html` |
| Replace the Hub screenshot on the homepage | Replace `site/images/hub/hub-screenshot.webp` (and `-mobile.webp`), keep each under ~200 KB, update the `width`/`height` in the `#hub` section if the size changes. Never use a screenshot showing real students' names, photos or messages. |
| Add a page | Create `site/<name>/index.html`; it is served at `/<name>` |
| Add a form endpoint | Add `api/<thing>/submit.js` |
| Deploy | Push to this repo's main branch; Vercel does the rest, once the club Vercel project's Root Directory is set to `club`. See `docs/DEPLOYMENT.md` |

## Run it locally
```bash
npm install
cp .env.local.example .env.local   # fill in DATABASE_URL and JWT_SECRET
npx vercel dev                     # http://localhost:3000
```

## Pages
`/` home, `/about`, `/how-it-works`, `/apply` (Cohort), `/apply/club`, `/apply-mentor`, `/apply-team`, `/join-us`, `/join-team`, `/mentor`, `/founders`, `/investor-network`, `/partners`, `/problems-to-solve`, `/resources`, `/brand` (brand guidelines and logo files, a generated page), `/location/oau`, `/tracker`, `/admin`.
