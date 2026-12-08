# Review of EHUB_SPEC.md against the existing codebase

*Written before this repo existed, against the `venture-built-club` marketing-site repo where the eHub baseline (`/portal`) and shared backend (`backend/`, `api/`) originally lived. Kept here because both blockers below still apply verbatim to this repo.*

Victor's spec is well-structured — the principles, ERD, and phasing are genuinely good — but there's one hard blocker and one scope-honesty issue that need resolving before Phase 1 starts.

## 🔴 Blocker: Vercel's 12-function cap

The shared Vercel project this started on was already at **11 of 12** serverless functions used by the marketing site alone. Phase 1 as scoped — chapters, cohorts, curriculum cloning, weeks, sessions, RSVP, QR attendance, assignments, submissions, admin review queue with rubric, dashboard aggregation — is naturally 20-40+ REST endpoints under normal conventions. That cannot fit in a 12-function budget, Hobby or otherwise, without an explicit architectural decision.

This repo being split out from the marketing site resets the function count to 0, which buys room, but the ceiling still exists (12 on Hobby) and will be hit again fast once Phase 1 actually lands chapters/cohorts/weeks/sessions/assignments/submissions/reviews as separate endpoints. Decide **before** schema work starts:
- Consolidate aggressively into resource-router functions — one file handling GET/POST/PATCH/DELETE for a whole resource type, dispatching on `req.method` — the `backend/adminResource.js` factory pattern in the marketing-site repo is a working example of this.
- Or a single catch-all `api/[...route].js` with internal routing (Express-style), which sidesteps the per-file function count entirely.
- Or upgrade off the Hobby plan.

## 🟡 The spec didn't actually inspect the codebase

Section 15 says "inspect the existing codebase before proposing changes... match existing conventions and do not assume." It didn't happen before the spec was written. There's a live `database/migrations/schema.sql` (copied into this repo for reference) with tables the spec never mentions:
- `events` / `event_rsvps` — already has a `pillar` field (`knowledge_gap`, `co_builders`, `events`, `grants`, `alumni`) and a real, working endpoint (`api/events/list.js`)
- `progress_items` / `user_progress` — a flat progress-tracking system, not week-based
- `grants`, `alumni_profiles`, `co_builder_requests` — an entire existing "5 pillars" model

None of these map cleanly onto the new Chapter → Cohort → Week → Venture model. **Explicit call needed**: deprecate-and-replace, or bridge/migrate. Silently ignoring it means duplicate tables or a quietly broken `events` endpoint.

Also worth knowing: **`index.html` in this repo (the old `/portal`) is ~100% hardcoded mock data** — dashboard stats, directory cards, events, resources, co-builders, progress bar, all static HTML. Only login/register actually hit the API. So "a baseline UI exists with four views" undersells it — there's no real data wiring to refactor on top of, it's closer to a from-scratch build behind a working login screen.

## Smaller gaps worth a line each

- **QR check-in mechanism isn't specified** — who generates the code (per-session, time-boxed?), who scans (chapter admin's phone scanning the student, or student scanning a venue code)? Needs a one-paragraph answer before Phase 1 build.
- **Notifications channel is undecided** (Phase 2) — VBC runs almost entirely on WhatsApp for comms, not email. Worth deciding the channel early rather than defaulting to in-app/email by omission.
- **Submission has three relations** (assignment, venture, user) per the ERD prose but the Mermaid diagram doesn't show it that explicitly — a documentation clarity note, not a design flaw.
- Review-load math checks out (40 × 7 = 280/cohort) — that volume estimate is reasonable and the "claim-an-item" queue design is the right call for it.

## What's solid

Principles are coherent (Week-as-spine, `chapter_id` everywhere, admin-only review with an explicit peer-review extension point), the ERD is properly normalized, Venture-separate-from-User is the right call, phases are sensibly staged, and the acceptance criteria are concrete and testable, not vague. The defaults-for-open-questions approach (section 14) is exactly right for not blocking a build.

**Bottom line:** don't start Phase 1 build until someone explicitly answers the function-count architecture question and the existing-schema migration question — those two reshape the implementation plan, not just the detail. Everything else is normal spec refinement that can happen as you go.
