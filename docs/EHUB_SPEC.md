# Venture Built Club eHub: Agent Handoff

*Shared by Victor, Head of Platforms.*

## 1. Context

**Venture Built Club (VBC)** is a community for university students to learn and grow into founders before they leave school. The **eHub** is the platform layer of VBC. It works like Y Combinator's Startup School: a structured 12-week program where each week produces a concrete deliverable, ending in a Grand Pitch.

A baseline UI exists with four views:
- **Dashboard**: welcome, "Up next" session card with RSVP, stat cards (co-builder requests, % progress, sessions this month), upcoming sessions, co-builder requests.
- **Member Directory**: search bar and member cards (initials avatar, name, level and department, skill tags, Connect button).
- **Events & Sessions**: Upcoming and Past tabs, session rows with RSVP.
- **Sidebar nav**: Dashboard, Member Directory, Events & Sessions, Resources, Co-Builders, Progress Track.

**Visual identity (keep it):** deep forest green sidebar and primary buttons, bright mint/green accent, off-white page background, white rounded cards, bold geometric sans headings, pill-shaped tags and buttons.

**The core problem with the baseline:** it is a community portal (directory plus events). The product is a learning program. The curriculum appears nowhere in the UI. The job is to make the hub **curriculum-first, with community wrapped around it**.

## 2. Decisions already made

| Topic | Decision |
|---|---|
| Cohorts | **Fixed cohorts**, size not decided yet. Make capacity a configurable field, never hardcode it. |
| Assignment review | **Admins review everything.** Design the review model so peer or mentor review can be added later without a rewrite. |
| Grand Pitch | **Admins decide** who pitches and the outcomes. |
| Multi-university | **Multiple universities share one hub.** Cohorts are **per campus** (chapter). |
| Physical footprint | **Only one campus is live today.** Build the chapter layer now, with a single chapter in use. |
| Cross-campus sync | Deferred. The club will handle synchronization later, but the data model must not block it. |
| Purpose | **Mostly a personal growth workspace for students.** Not an investor marketplace for now. |

## 3. Product principles

1. **Every week produces an artifact.** Weekly deliverables accumulate into the founder's Grand Pitch, so progress is real and not a decorative percentage.
2. **Curriculum is the spine.** Sessions, assignments, and resources all hang off a Week.
3. **Student's own record first.** A "my journey" view (deliverables, feedback, attendance, milestones) is the core of the student experience.
4. **Chapter-scoped by default, network-wide by exception.** Every entity that belongs to a campus carries a `chapter_id`. Online elements can be network-wide.
5. **Admin time is the scarce resource.** Anything that makes review faster (rubrics, templates, queues) is high priority.
6. **Don't over-build for investors yet.** Keep the venture profile as the student's portfolio. An investor-facing view can come later as an export or public-profile toggle.

## 4. Curriculum (source of truth for seed data)

Masterclasses are **in person, for the cohort**. Webinars are **online, open to the whole community**. The program ends with the **Grand Pitch**: rehearsal, then the flagship pitch for investors and partners.

| Wk | Title | Format |
|---|---|---|
| 01 | Kickoff and co-builders | Masterclass |
| 02 | Problem validation | Masterclass |
| 03 | Solution and MVP | Masterclass |
| 04 | Founder: first version | Webinar |
| 05 | Market sizing | Masterclass |
| 06 | Operator: reading a market | Webinar |
| 07 | Founder: first 10 customers | Webinar |
| 08 | Business model and users | Masterclass |
| 09 | Unit economics and models | Masterclass |
| 10 | Fundraising 101 | Masterclass |
| 11 | Founder: how raising goes | Webinar |
| 12 | Investor: pitch teardown | Webinar |
| Final | Grand Pitch | Rehearsal, then flagship pitch |

**Proposed weekly deliverables (to be confirmed by the VBC team; treat as defaults):**

| Wk | Deliverable | Pitch section it feeds |
|---|---|---|
| 01 | Team and co-builder status, founder intent note | Team |
| 02 | Problem statement plus evidence from customer conversations | Problem |
| 03 | MVP scope: core user, core flow, what is explicitly out | Solution |
| 05 | Market sizing worksheet | Market |
| 08 | Business model and target-user definition | Business model |
| 09 | Unit economics model | Traction and economics |
| 10 | Draft fundraising ask | The ask |
| Webinar weeks | Short reflection or "what I'll do this week" note (light, optional) | n/a |

The deliverables **roll up into a pitch deck draft**, so by Week 12 the pitch is mostly assembled.

## 5. Information architecture

```mermaid
flowchart TD
    A[VBC eHub] --> B[Home]
    A --> C[Curriculum]
    A --> D[Sessions]
    A --> E[My Venture]
    A --> F[Network]
    A --> G[Library]
    A --> H[Grand Pitch]
    A --> I[Admin]

    B --> B1[Your next step]
    B --> B2[Up next session]
    B --> B3[Due items]
    B --> B4[Notifications]

    C --> C1[12-week roadmap]
    C --> C2[Week page]
    C2 --> C21[Prep material]
    C2 --> C22[Session info and RSVP]
    C2 --> C23[Recap and recording]
    C2 --> C24[Assignment and submission]
    C2 --> C25[Feedback received]

    D --> D1[Calendar]
    D --> D2[RSVP and waitlist]
    D --> D3[QR attendance check-in]
    D --> D4[Past session archive]

    E --> E1[Startup profile]
    E --> E2[Weekly deliverables]
    E --> E3[My journey]
    E --> E4[Pitch deck draft]
    E --> E5[Team and co-builders]

    F --> F1[Member directory with filters]
    F --> F2[Co-builder requests]
    F --> F3[Pods of 4-6 founders]

    G --> G1[Templates and guides]
    G --> G2[Recordings and slides]

    H --> H1[Readiness status]
    H --> H2[Rehearsal scheduling]
    H --> H3[Pitch submission]
    H --> H4[Decision and feedback]

    I --> I1[Cohort and admission]
    I --> I2[Review queue]
    I --> I3[Session and content editor]
    I --> I4[Attendance and progress analytics]
    I --> I5[Pitch scoring panel]
    I --> I6[Announcements]
```

## 6. Roles and access

| Role | Scope |
|---|---|
| Community member | Webinars, library, limited directory access |
| Cohort member | Full curriculum, masterclasses, assignments, venture workspace, co-builder matching |
| Chapter admin | Their campus: admission, attendance, reviews, announcements |
| Super admin | All chapters: curriculum, cohorts, pitch selection, analytics |
| Mentor / speaker | Optional for now; session and office-hours scope only |

The baseline dashboard greets "Admin". Member and admin dashboards are different products and need separate views.

## 7. Multi-campus model (decided)

**Cohorts are per campus (chapter).** Masterclasses run in person within each chapter. Webinars and cross-campus networking are online and can span chapters.

Rules for the data model:
- `University` has many `Chapter`. A `Chapter` is the unit that hosts cohorts and in-person sessions.
- `Cohort` belongs to exactly one `Chapter`.
- `Session` has a `scope`: `chapter` (in person, tied to a chapter and cohort) or `network` (online, open to everyone).
- `User` belongs to a chapter. The directory and co-builder matching can be queried **across** chapters, since that is a differentiator.
- Admin permissions are scoped: chapter admins act only within their chapter, super admins act across all.
- The curriculum is a **template** that cohorts instantiate by cloning Weeks. This allows each chapter to run on its own schedule now and be synchronized later without a rewrite.

Only one chapter is live today. **Do not build chapter-switching UI yet**, but every query and permission check should already go through `chapter_id`.

**Deferred (future "sync" problems, keep the model open for these):** aligning cohort calendars across chapters, shared network-wide sessions with per-chapter attendance, curriculum versioning across running cohorts, cross-chapter pods.

## 8. Data model

```mermaid
erDiagram
    UNIVERSITY ||--o{ CHAPTER : hosts
    CHAPTER ||--o{ USER : has
    CHAPTER ||--o{ COHORT : runs
    COHORT ||--o{ MEMBERSHIP : contains
    USER ||--o{ MEMBERSHIP : holds
    COHORT ||--o{ WEEK : instantiates
    WEEK ||--o{ SESSION : includes
    WEEK ||--o{ ASSIGNMENT : sets
    WEEK ||--o{ RESOURCE : attaches
    SESSION ||--o{ RSVP : receives
    SESSION ||--o{ ATTENDANCE : records
    USER ||--o{ RSVP : makes
    USER ||--o{ ATTENDANCE : has
    ASSIGNMENT ||--o{ SUBMISSION : receives
    USER ||--o{ SUBMISSION : submits
    SUBMISSION ||--o{ REVIEW : gets
    ADMIN ||--o{ REVIEW : writes
    USER ||--o{ VENTURE_MEMBER : joins
    VENTURE ||--o{ VENTURE_MEMBER : has
    VENTURE ||--o{ SUBMISSION : owns
    VENTURE ||--o{ PITCH_ENTRY : enters
    PITCH_ENTRY ||--o{ PITCH_SCORE : scored_by
    ADMIN ||--o{ PITCH_SCORE : gives
    USER ||--o{ CONNECTION : requests
```

Key design notes:
- **Venture is separate from User.** Students pivot ideas and team up, so the venture needs its own lifecycle. Deliverables attach to the venture where relevant.
- **Week is the spine.** Sessions, assignments, and resources all hang off it. A new cohort is created by cloning a template curriculum.
- **Cohort capacity** is a field (nullable until decided). Status values: `applications_open`, `running`, `graduated`.
- **Submission status values:** `submitted`, `in_review`, `needs_revision`, `approved`.
- **Review** stores rubric scores plus one comment, so it can later be authored by a peer or mentor instead of an admin.
- **Connection status values:** `pending`, `accepted`, `declined`.
- **Session** has `format` (`masterclass` | `webinar`), `scope` (`chapter` | `network`), and a nullable `chapter_id`.

## 9. Key flows

**Review and readiness flow**

```mermaid
flowchart LR
    A[Student submits] --> B[Review queue]
    B --> C{Admin reviews with rubric}
    C -->|Approved| D[Counts toward progress]
    C -->|Needs revision| E[Student revises]
    E --> B
    D --> F{Readiness gate met?}
    F -->|Yes| G[Eligible for Grand Pitch]
    F -->|No| H[Keep working through weeks]
    G --> I[Admin scoring panel]
    I --> J[Decision and feedback to student]
```

**Student lifecycle**

```mermaid
flowchart LR
    A[Join community] --> B[Apply to cohort]
    B --> C{Admitted?}
    C -->|No| D[Stay community member: webinars and library]
    C -->|Yes| E[Cohort member]
    E --> F[Weekly loop: attend, submit, get reviewed]
    F --> G[Graduate cohort]
    G --> H{Pitch-eligible?}
    H -->|Yes| I[Grand Pitch]
    H -->|No| J[Graduate without pitch]
```

## 10. Specifications by area

### 10.1 Dashboard (member view)
- Lead with a **"Your next step"** card (for example "Submit Week 3 MVP scope, due Friday").
- Replace generic stats with: current week ("Week 3 of 12"), assignments due, sessions attended (for example 2/3).
- Keep "Up next" session card with RSVP. Show session format badge (Masterclass or Webinar).
- Keep co-builder request widget.
- **Progress definition (proposal, confirm with team):** weighted approved assignments plus attendance. Document the formula in the UI so it never feels arbitrary.

### 10.2 Curriculum and Week pages
- Roadmap view of all 12 weeks plus the Grand Pitch, with states: locked, current, submitted, in review, approved, missed.
- Week page: prep material, session details and RSVP, recap and recording (after the session), assignment brief with template, submission form, and feedback.
- Webinar weeks are open to the community. Masterclass weeks and assignments are gated to cohort members.

### 10.3 Sessions
- Format tag, RSVP states (going, waitlist, attended, missed), add-to-calendar.
- **QR check-in** for in-person masterclasses so attendance data is reliable.
- Past sessions become a **library**: recording, slides, recap, linked assignment.
- Enforce cohort vs community access.

### 10.4 Member Directory and co-builders
- Filters: skills, university, level, stage, "looking for", availability ("open to co-build" or "has a team").
- Cards show **what the person is building**, not only department and level.
- Connect opens a short request with a message and tracks pending, accepted, declined.
- Cross-campus discovery is allowed and encouraged.

### 10.5 Admin console
- **Review queue:** claim-an-item behavior, status flow, age of oldest submission, rubric-based scoring (a few criteria plus one comment). Rough load: about 40 students × 7 deliverables = 280 reviews per cohort, so speed matters.
- Cohort and admission management (application intake, accept, waitlist, capacity).
- Session and content editor, announcements.
- Attendance and progress analytics (who is slipping, which weeks have drop-off).
- Pitch scoring panel (see 10.6).

### 10.6 Grand Pitch
- **Readiness gate** based on required approved weeks (threshold set by admins).
- Scoring rubric published to students upfront so selection feels earned.
- Admin scoring panel with multiple scorers, a decision log (selected, finalist, not this round), and written feedback returned to the student.
- Rehearsal scheduling before the flagship pitch.

## 11. Build phases

**Phase 1: Program core (make it a school)**
- Chapters, cohorts, admission, roles and permissions (chapter-scoped).
- Curriculum template, cohort cloning, Week pages, and the roadmap.
- Sessions with RSVP and QR attendance.
- Assignments, submissions, **admin review queue** with rubric.
- Real progress calculation and the member dashboard rebuilt around "next step".
- Resource library (basic).

**Phase 2: Growth workspace (make it sticky)**
- Venture profile and "my journey" view.
- Weekly deliverables rolling up into a pitch deck draft.
- Directory filters, co-builder requests with states, pods of 4-6 founders.
- Notifications and nudges.

**Phase 3: Pitch selection**
- Readiness gate, rehearsal scheduling, scoring panel, decisions and feedback.

**Phase 4: Scale and later**
- Peer or mentor review, mentors and office hours, alumni tier.
- Cross-chapter synchronization (calendar alignment, network sessions with per-chapter attendance, curriculum versioning).
- Investor/partner-facing view and exports, only if the pipeline goal becomes real.

## 12. Acceptance criteria for Phase 1

- A super admin can create a chapter, create a cohort under it, and clone the 12-week curriculum into that cohort.
- A student can apply, be admitted by a chapter admin, and then sees the Week-based curriculum roadmap.
- Cohort members can RSVP to a masterclass, and a chapter admin can check them in by QR. Community members can RSVP to webinars only.
- A student can submit a deliverable, see its status, receive rubric-based feedback, and resubmit after "needs revision".
- Admins can claim, review, and resolve submissions from a queue, and cannot see other chapters' data unless they are super admins.
- The dashboard shows the current week, due items, and one clear "next step".
- Progress percentage is computed from a documented formula based on approved assignments and attendance.
- Every chapter-scoped query is filtered by `chapter_id`.

## 13. Non-goals (for now)
- Investor marketplace or investor accounts.
- Multi-campus chapter-switching UI.
- Peer review and mentor workflows.
- Cross-campus calendar synchronization.
- Payments or paid tiers.

## 14. Open questions (do not block on these; use defaults and flag)
1. Cohort size (affects capacity and waitlist behavior). Default: a configurable cap, no default value.
2. Exact weekly deliverables and the assignment rubric criteria. Default: the proposal in section 4.
3. Graduation criteria (attendance threshold, assignments approved, or Grand Pitch). Default: configurable thresholds.
4. Readiness-gate threshold for the Grand Pitch. Default: configurable by super admin.
5. Admission process: application form, selection criteria, who decides. Default: simple application form reviewed by chapter admins.
6. Tech stack and existing codebase conventions. Inspect the repo before choosing anything; do not assume.

## 15. Instructions for the working agent
- Read this file fully, then inspect the existing codebase before proposing changes. Match existing conventions and stack.
- Preserve the current visual identity (section 1).
- Start with Phase 1. Propose a short implementation plan and the schema first, then build in small, reviewable steps.
- Where this spec is ambiguous, pick the default stated above, note it, and keep going.
- All technical diagrams you produce must use **Mermaid**, not ASCII art.
