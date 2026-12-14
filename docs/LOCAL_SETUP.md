# Run the hub on your own computer

This is for the tech team. The real passwords and keys are **not** in this repo (on purpose). The live ones are in Vercel (Project > Settings > Environment Variables); ask Enny for them through a password manager, never WhatsApp, email or a commit.

## 1. Install
You need Node.js 20 or newer and the Vercel CLI (`npm i -g vercel`).

```bash
npm install
```

## 2. Make your `.env.local`
Copy the template and fill it in. `.env.local` is in `.gitignore`, so git will never upload it. **Never commit it.**

```bash
cp .env.local.example .env.local
```

| Name | What it is | Needed? |
|---|---|---|
| `DATABASE_URL` | Postgres connection string. Supabase: Project Settings > Database > Connection string | Yes |
| `JWT_SECRET` | A long random string used for logins. Make one with `openssl rand -hex 32` | Yes |
| `SITE_URL` | `http://localhost:3000` locally (the live site is `https://hub.venturebuiltclub.com`). Used for links in emails | For email links |
| `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DAILY_CAP` | Sending email (see `docs/EMAIL_SETUP.md`) | Optional |
| `GOOGLE_CLIENT_ID` | Shows "Continue with Google" (see `docs/GOOGLE_SIGNIN.md`) | Optional |
| `CRON_SECRET` | Protects the daily digest job | Optional |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Phone push alerts (see `docs/PHONE_ALERTS.md`) | Optional |
| `WHATSAPP_COMMUNITY_URL` | WhatsApp community link shown in the hub | Optional |
| `MCP_ENABLED`, `MCP_EXTRA_REDIRECTS`, `MCP_REVOKE_BEFORE` | Claude connector (`docs/CLAUDE_CONNECTOR.md`) | Optional |
| `READER_ALLOW_HTTP`, `READER_ALLOW_LOCAL` | Document reader, local testing only. Never set these live | Optional |

### Use a separate test database, not the live one
Use a second free Supabase project (or a local Postgres) for `DATABASE_URL`, and your own `JWT_SECRET`. That way nobody can change real member data by accident, and live logins do not work on a developer's laptop.

## 3. Create the tables
In the SQL editor of your **test** database run these two files, in this order:
1. `database/migrations/schema.sql`
2. `database/setup/FULL_DATABASE_SETUP.sql`

(Later, after a release adds a migration, sign in to the admin and use Home > Setup check > "Fix it for me".)

## 4. Start it
```bash
npm run dev
```
This runs `vercel dev` and serves the pages and the API together at http://localhost:3000. The first time it asks you to log in to Vercel and link the project: answer "no" to pulling live settings if you want to stay on your test database.

## 5. Create your first admin
Sign up in the hub as a normal member, then in the SQL editor:

```sql
update users set role = 'super_admin' where email = 'you@example.com';
```

Sign in again and open `/admin`.

## If a key leaks
If any key or password is ever pasted somewhere public, change it straight away (Supabase, Resend, or the `JWT_SECRET` in Vercel) and redeploy. Changing `JWT_SECRET` signs everyone out, which is fine.
