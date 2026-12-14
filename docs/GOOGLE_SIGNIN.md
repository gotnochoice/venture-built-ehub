# Sign in with Google

The hub shows a **Continue with Google** button on the sign-in page once one setting is added. Until then the button
stays hidden and nothing else changes.

## What it does

- Someone whose email **already has a hub account** is signed in to it. Google has confirmed that address, so it is safe.
- Someone **new** is asked to tick the Privacy Notice first, then gets a normal member account (they join the Club, or
  their cohort if their application was accepted), and goes to the usual welcome screen.
- **Mentors, employers and co-founder invitees** still use **Sign Up**, because that form collects what we need from them.
- Suspended accounts are still refused. Google accounts get a random password nobody knows; "Forgot password?" lets the
  person set their own if they want one.

## Setup (about 10 minutes, free)

1. Go to <https://console.cloud.google.com/> and create a project (for example "Venture Built Hub").
2. **APIs & Services → OAuth consent screen**: choose **External**, add the app name, your support email, and the
   hub address `hub.venturebuiltclub.com` as an authorised domain. Publish the app (move it from "Testing" to "In
   production"), or only people you list as test users can sign in.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorised JavaScript origins**: `https://hub.venturebuiltclub.com` (add any other address the hub opens on).
   - Leave redirect URIs empty. This sign-in does not use them.
4. Copy the **Client ID** (it looks like `1234-abc.apps.googleusercontent.com`). It is **not a secret**: it is
   visible in the page. There is no client secret to copy.
5. In Vercel: **Project → Settings → Environment Variables**, add `GOOGLE_CLIENT_ID` with that value for Production,
   then **Redeploy**.

## Check it works

1. Hard refresh the sign-in page (Ctrl+Shift+R). A "Continue with Google" button appears under Sign In.
2. Sign in with a Google account that already has a hub account: you land in the hub.
3. Try a Google account with no hub account: you are asked to agree to the Privacy Notice, then taken to the welcome screen.

If the button does not show, `GOOGLE_CLIENT_ID` is missing or the site has not been redeployed. If Google says
"origin not allowed", the address is missing from **Authorised JavaScript origins**.

## How it is kept safe

The browser only passes Google's signed token to us. Our server checks the signature against Google's published keys,
that it was issued for **this** app, that it has not expired, and that the email is verified. Nothing the browser says
about who someone is is trusted without that check. Attempts are rate-limited like the password sign-in.
