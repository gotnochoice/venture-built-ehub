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
4. Run `backend/email_v1.sql` (password reset) and `backend/email_v2.sql` (email confirmation) in Supabase (both are also in `backend/ALL_NEW_MIGRATIONS.sql`).
5. Redeploy.

## What uses it
- Forgot password: `api/auth/forgot.js` and `api/auth/reset.js` (links work once, for one hour, max 3 per hour).
- Email confirmation: `api/auth/verify.js` and `lib/ehub/verification.js`. New sign-ups are emailed a 48-hour link; existing members see a dashboard banner. It never blocks anyone. Opening a password-reset link also confirms the address. Later emails (e.g. a digest) should only go to confirmed addresses.
- The confirmation email also carries a short "Happening on the hub" block (up to 3 upcoming events, 3 new opportunities, the latest all-member announcement; titles only, no names or message text). Built in `lib/ehub/hubHighlights.js`; it is left out if there is nothing to show. Password-reset emails stay plain on purpose.
- `lib/email.js` is the single place that talks to Resend. It never throws; if email isn't set up or
  Resend is down, callers get `{ok:false}` and the hub carries on.

## Free plan limits (check resend.com/pricing, they change)
100 emails per day and 3,000 per month. Plenty for password resets; a daily digest to every member
would outgrow it, so the digest should only email people who have something new.
