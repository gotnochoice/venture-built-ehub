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
4. Run `database/migrations/email_v1.sql` (password reset) and `database/migrations/email_v2.sql` (email confirmation) in Supabase (both are also in `database/setup/ALL_NEW_MIGRATIONS.sql`).
5. Redeploy.

## What uses it
- Forgot password: `api/auth/forgot.js` and `api/auth/reset.js` (links work once, for one hour, max 3 per hour).
- Email confirmation: `api/auth/verify.js` and `backend/ehub/verification.js`. New sign-ups are emailed a 48-hour link; existing members see a dashboard banner. It never blocks anyone. Opening a password-reset link also confirms the address. Later emails (e.g. a digest) should only go to confirmed addresses.
- The confirmation email also carries a short "Happening on the hub" block (up to 3 upcoming events, 3 new opportunities, the latest all-member announcement; titles only, no names or message text). Built in `backend/ehub/hubHighlights.js`; it is left out if there is nothing to show. Password-reset emails stay plain on purpose.
- Weekly digest and nudges: `backend/ehub/engagement.js` (admin page: Engagement). One email a week with the weekly question and the "Happening on the hub" block, only to members with a confirmed email who have not switched off "Weekly email" in Notifications. Nobody gets it twice in a week (log in `engagement_emails`, needs `database/migrations/engage_v1.sql`). It goes out on its own on Mondays and Tuesdays through Vercel Cron (`vercel.json` -> `api/cron/digest.js`, 80 emails per run to stay under the daily limit). **For the automatic send, add an environment variable `CRON_SECRET` in Vercel (any long random string) and redeploy.** Without it the automatic run refuses to do anything; the "Send now" button in the admin still works.
- `backend/email.js` is the single place that talks to Resend. It never throws; if email isn't set up or
  Resend is down, callers get `{ok:false}` and the hub carries on.

## Free plan limits (check resend.com/pricing, they change)
100 emails per day and 3,000 per month. Plenty for password resets; a daily digest to every member
would outgrow it, so the digest should only email people who have something new.

## Announcements by email

Every announcement can also be emailed (the "Also email this to members" box is ticked by default). It goes only to members in the right audience who have a confirmed email and have not turned off "Announcements" in Notifications. Each click sends to at most 40 people so the free Resend limit (100 a day) is not blown: if more are left, the Announcements list shows "Email the rest (N)". Nobody is emailed the same announcement twice. Needs `database/migrations/announce_v2.sql` run in Supabase (Setup check says so). An announcement can also ask a multiple-choice question, such as T-shirt size, with answers shown in the list under "Answers" and downloadable as CSV.

## Automatic update emails

When a new session, assignment, job, opportunity or tool is added, the hub posts a catchy update in Announcements and emails the right members (a cohort's session or assignment goes to that cohort only; everything else goes to the whole chapter). Switch each kind on or off in Admin > Announcements > Automatic updates. Needs `announce_v2.sql` and `announce_v3.sql` (Home > Settings and health checks > Run setup check > Fix it for me).

- **Daily limit:** at most 90 emails a day (set `EMAIL_DAILY_CAP` in Vercel to change it; the free Resend plan allows 100). Anything over the limit is sent the next morning by the daily job.
- **Daily job:** `vercel.json` now has ONE daily cron (08:00 UTC) calling `/api/cron/digest`. It sends any waiting update emails, and on Monday and Tuesday it also sends the weekly digest. It still needs `CRON_SECRET` set in Vercel.
- **No spam:** if three of the same kind are posted within an hour (for example a whole cloned curriculum), the rest are not announced one by one. Each thing is announced once only. Someone who joins later is not sent old news.
- Members can stop these emails by turning off "Announcements" in Notifications.
