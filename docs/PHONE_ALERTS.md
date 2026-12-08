# Phone alerts, "add to home screen" and invites

Three things to get students back into the hub:

1. **Add to home screen** - on a phone the hub offers to install itself like an app (Android: one tap; iPhone: a short how-to).
2. **Phone alerts** (web push) - a buzz for replies, connection requests/accepts, direct messages, announcements and new opportunities, even when the hub is closed. Each kind follows the member's Notification switches and "pause".
3. **Invite a friend** - every member has a personal link (`/?ref=<code>`), a Share on WhatsApp button, and an **Inviter** badge when a friend joins. Optionally a "Join our WhatsApp community" button.

## Switch it on (once)

1. Run `database/setup/ALL_NEW_MIGRATIONS.sql` (or just `database/migrations/growth_v1.sql`) in Supabase.
2. In the **admin panel -> Overview -> "Phone alerts setup"** (super admin) click **Make my keys**. Copy the three values into
   Vercel -> Settings -> Environment Variables with the same names, then redeploy:
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`  (secret - never share it)
   - `VAPID_SUBJECT`
3. Optional: `WHATSAPP_COMMUNITY_URL` = your WhatsApp group/community invite link (`https://chat.whatsapp.com/...`). The button only shows when this is set.
4. Open the hub on your phone -> Notifications -> **Turn on phone alerts** -> **Send me a test**.

Do not make new keys later unless you must: replacing them switches everyone's alerts off until they turn them on again.

## Notes

- **iPhone:** web alerts only work after the hub is added to the home screen (iOS 16.4 or newer). The hub explains this.
- Until the keys are set, nothing is sent and members just see "Phone alerts are not switched on yet".
- A member can have up to 5 devices. Phones that no longer exist are removed automatically.
- Alerts never block the thing that caused them: a message, connection or post always goes through even if an alert fails.
- Code: `backend/push.js`, `backend/ehub/growth.js`, `frontend/sw.js`, the "PHONE ALERTS" block in `index.html`.
