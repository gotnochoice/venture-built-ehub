# eHub roadmap (from the Product Improvements brief, Nov 2026)

## Decisions
- Every profile field is optional; empty means empty (never "None").
- Community members can create projects (Projects phase).
- Profile photos: yes (resized on device to 400px, stored in Vercel Blob under avatars/).
- Members can be under 18: profiles visible to signed-in members only; no
  public or external visibility by default; get a legal check (Nigeria Data
  Protection Act 2023) before any partner access or public showcase.

## Build order
| # | Phase | Status |
|---|-------|--------|
| 1 | Profile v1: bio, department/level, photo, interests, "what are you looking for", links; profile page with auto activity; interest filter; fields can be cleared | Done (needs database/migrations/profiles_v1.sql) |
| 2 | Safety basics: report profile/chat, guidelines, admin Reports view, suspend/unsuspend, moderation log | Done (needs database/migrations/safety_v1.sql) |
| 3 | Projects: multiple per student (all pathways), stages, team, links, cover image, report + admin hide | Done (needs database/migrations/projects_v1.sql) |
| 3b | My Venture folded into Projects (program venture flag) | Done (needs database/migrations/ventures_to_projects_v1.sql after projects_v1) |
| 4 | Welcome screen (no startup needed), Get started checklist, What's included, profile completion | Done |
| 5 | Opportunity Board: admin-posted internships, competitions, hackathons, fellowships, collaborator calls; deadlines, filters, archive | Done (needs database/migrations/opportunities_v1.sql) |
| 5b | Community rooms (replaces My Pod): open topic rooms for everyone, live chat with replies, unread counts, report/remove message, admin-managed rooms | Done (needs database/migrations/forum_v1.sql after safety_v1) |
| 6 | Notification settings: per-category pop-up toggles, pause, new triggers for Community replies and opportunities | Done (needs database/migrations/notifications_v1.sql) |
| 6a | Problems to Solve v2: admin-posted problems (incl. from businesses), "I'm interested", see who else is on it, link projects to a problem | Done (needs database/migrations/problems_v2.sql after projects_v1) |
| 6c | Admin analytics: members, who's actually active, activation, community/problem/project/opportunity use, needs-attention list (counts only, no names) | Done (no SQL needed; richer once other migrations are run) |
| 6d | Global search: one box across people, projects, rooms, problems, opportunities (respects chapter/connection privacy; never searches message text) | Done (no SQL needed) |
| 6d2 | WhatsApp-style count badges on the sidebar (messages, community, co-builder requests, new announcements/opportunities/problems), tab title and phone menu total | Done (no SQL needed) |
| 6d3 | Privacy and blocking: hide from directory/search, keep profile private, who can send requests, two-way block (profiles, chats, Community, search); peers' journey logs locked down | Done (needs database/migrations/privacy_v1.sql) |
| 6d4 | Admin Activity feed: live timeline of sign-ups, learning, connections, projects, Community posts, reports and moderation (no DM or journal text) | Done (no SQL needed) |
| 6d5 | Display size: on wide screens with Windows/OS display scaling above 100%, the hub (login page included) is drawn at one screen pixel per layout pixel, matching browser zoom exactly (pixel-checked on the login page). Sidebar toggle 'Display: Compact/Standard'. Never shrinks twice if the browser is already zoomed out; never changes phones or small windows. | Done — the Compact/Standard toggle is still only in the legacy frontend; the redesigned Hub has no settings equivalent yet (repo scan, item E) |
| 6d6 | Sign-up consent: required Privacy Notice tick box (enforced on the server), in-hub Privacy Notice, records when/which version was accepted | Done (needs database/migrations/consent_v1.sql; notice text needs legal review) |
| 6d7 | Leaderboard is compulsory for Club and Cohort (opt-in removed); Privacy panel is one choice (everyone / private / hidden) | Done |
| 6d8 | 'Good to know' on the welcome screen (leaderboard line for Club/Cohort), one-time dashboard 'Things to know' card for Club/Cohort, admin announcement templates | Done — but the redesigned Hub has not yet re-added the welcome-screen line and the one-time 'Things to know' card (tracked in the repo scan, item E) |
| 6f | Security and quality review: stored XSS fixed, sessions/journal access fixed, sign-in lockout, server-side sign-up checks, chat limits, headers, dependency clean-up, accessibility audit (see docs/SECURITY.md); clean-start reset scripts; RLS script | Done (needs database/migrations/security_v1.sql; rls_v1.sql optional) |
| 6e | Email via Resend: Forgot password built (needs database/migrations/email_v1.sql + RESEND_API_KEY/EMAIL_FROM, see docs/EMAIL_SETUP.md). Email confirmation built (needs database/migrations/email_v2.sql). Daily digest done: /api/cron/digest.js (announcements flush, weekly digest, streak nudges), scheduled 08:00 UTC in vercel.json | Done |
| 7 | Approved partner access, public showcase, Summit (after legal check) | Later |

## Evidence labels in use
- "Self-reported": skills, interests, bio (typed by the student)
- "Recorded by the hub": modules done, sessions attended, journey entries
- "Reviewed": cohort submissions approved by an admin (shown in My Journey)
- "Verified": not built yet
