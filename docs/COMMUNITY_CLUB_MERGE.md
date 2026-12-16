# Community + Club merge

**What changed:** the Club is now the one open track. There is no application and nothing to review. Everyone who was in the Community moves into the Club, and anyone who signs up from now on joins the Club straight away. The Cohort stays the selective 12-week programme. The Community *rooms*, the member directory and opportunities stay open to everyone: Community is a place, not a membership level.

## How to run it (in this order)
1. **Send the announcement email first** (text below). Use Admin > Email list, group "Community" (or Everyone), copy the emails into Bcc, in groups of 90.
2. **Admin > Home > Setup check > "Fix it for me".** This creates two small tables the move needs. Until it has run, the Move button refuses politely and nothing changes.
3. **Admin > All members > "Count them"** to see how many people will move, then **"Move Community into the Club"**. It works in batches of 400 and shows progress; if it stops, press it again (it only picks people still in the Community).
4. Check a few people in All members (Pathway filter: Club). Moved people appear as Club members the next time they open the hub.
5. **Nobody is locked out.** The move does not switch the Club checklist on. Moved members and new sign-ups go straight into the hub, and see a short "Finish your setup" card on their dashboard (profile basics, three quick taps and the Club commitments, about two minutes). The photo, LinkedIn, follow-us ticks and the longer answers are optional extras. Admin > Onboarding checklist > Club shows who has finished. If you ever want to hold people at the checklist, you can still switch it on from that page.

## What the move does to each person
- Role becomes Club member, with an admitted membership on the chapter's Club Track.
- Profile, connections, messages, streak and everything else are kept.
- On their dashboard they will see a short "Finish your setup" card. It takes about two minutes and unlocks learning, connecting with others and meeting mentors.
- They start **hidden on the Club leaderboard**; a card on the Leaderboard page lets them show themselves (and hide again) any time. Everyone else on the board is unaffected.
- Suspended accounts and admins are not moved.

## Undo
Run `database/one-off/undo_community_merge.sql` in the Supabase SQL editor. It reads the log the move wrote (`community_merge_log`) and puts exactly those people back as Community members. Their Club membership is kept as history, nothing is deleted.

## After the move
- New sign-ups become Club members automatically. A member who later leaves the Club becomes a Community member and can rejoin with one tap ("Join the Club" on the dashboard).
- A Cohort member stays a Cohort member (a Cohort place always wins over the Club).
- The "best 10 pitch at the summit" rule is not built into the code: pick it from the Club leaderboard, counting only people who chose to be shown.

## Announcement email (edit freely)

**Subject:** One path for everyone on Venture Built

Hi {first name},

Big news: the Venture Built Club is now open to everyone, free, with no application.

Until now the Community and the Club were separate. From today you are in the Club, which means you get the full structured path: 9 modules of short video lessons with class tests, an assignment for each module, the Builder Log and the Club leaderboard, plus everything you already use: the community rooms, the member directory and opportunities.

What stays the same: your profile, your connections, your messages and your streak. Nothing is lost.

What you may notice: a new Club menu when you next open the hub, and a short setup (about three minutes: your profile, a few taps and two short answers) so we can point you to the right lessons and people. The Club leaderboard is your choice: you are hidden by default and can switch yourself on from the Leaderboard page whenever you like.

The Cohort remains our selective 12-week programme. If you want a place in the next one, you can join the waiting list from your dashboard.

Open the hub: https://hub.venturebuiltclub.com

See you inside,
The Venture Built team
