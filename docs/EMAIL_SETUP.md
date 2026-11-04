# Email setup (Resend)

The hub sends email through Resend (https://resend.com). Nothing sends until these are set.

## One-time setup
1. Create a Resend account and add your domain (Domains, Add Domain). Resend shows DNS records
   (SPF, DKIM, and a return-path record). Add them where the domain's DNS is managed, then press Verify.
2. API Keys, Create API Key, "Sending access", limited to that domain. Copy it (shown once).
3. In Vercel (project, Settings, Environment Variables) add, for Production, Preview and Development:
   - `RESEND_API_KEY`  the key (starts with `re_`)
   - `EMAIL_FROM`      e.g. `Venture Built <hello@venturebuiltclub.com>` (must be on the verified domain)
   - `SITE_URL`        optional, defaults to `https://hub.venturebuiltclub.com`
4. Run `backend/email_v1.sql` in Supabase (it is also in `backend/ALL_NEW_MIGRATIONS.sql`).
5. Redeploy.

## What uses it
- Forgot password: `api/auth/forgot.js` and `api/auth/reset.js` (links work once, for one hour, max 3 per hour).
- `lib/email.js` is the single place that talks to Resend. It never throws; if email isn't set up or
  Resend is down, callers get `{ok:false}` and the hub carries on.

## Free plan limits (check resend.com/pricing, they change)
100 emails per day and 3,000 per month. Plenty for password resets; a daily digest to every member
would outgrow it, so the digest should only email people who have something new.
