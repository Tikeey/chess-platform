# CLAUDE.md — Chess Learning Platform (working title)

Read this project specification fully each session. Start with section 3 and [the shared agent handoff](docs/agent-handoff.md). Move resolved questions to the Decision Log.

---

## 1. How to work with the user (read first)

- Two students own the project. Codex coordinates reviews. Claude Code is implementer A and the incoming agent is implementer B. Report gaps in this specification to the owner.
- Section 13 (**Open Questions**) lists everything that is undecided. Before implementing anything that touches an open question, **stop and ask the user**. Offer 2–3 options with a recommendation, then record the answer in the Decision Log. Never silently invent behavior for an open question.
- At the start of a session, check which open questions block the current task and ask about them first. Keep questions short and grouped.
- During parallel work write separate stage reports. Codex updates shared status after review. Inspect the working tree before any Git operation.
- If you notice a contradiction, a missing edge case, or a scope risk anywhere in this file, say so. Do not just comply.
- Language: **chat with the user in Russian** unless they switch. **Code, comments, commit messages, docs and this file are in English.**
- Do not choose or change the **tech stack** on your own (see section 9). Do not scaffold the project until the stack is confirmed.
- Work in small, reviewable steps. Explain non-obvious decisions briefly. Never commit secrets.

---

## 2. Project overview

**Purpose:** a platform where anyone can learn chess freely and in a structured way.

**Core idea (combined model):**
1. **Classes**, similar to Microsoft Teams: a teacher publishes learning materials, lectures and assignments; students complete them.
2. **Interactive chess puzzles** as the main kind of task, similar to chess.com puzzles (a board where the student makes moves, and the system checks them).
3. **Ratings** inside a class and between classes.
4. **Gamification:** a character that grows as the user learns (hero's journey), streaks, and an activity calendar.

**Business model idea** (for the presentation, not for real implementation):
- Free: **public classes**, which work as leveled tutorial-style courses, like Stepik or Red Hat Academy (self-paced, no individual attention to students).
- Paid: **private classes** with teachers, unique assignments and their own teaching approach.
- Payment is a **stub** for now (see section 6.9).

---

## 3. Context and constraints (university exam)

This project is the final exam project for the course **Basics of Information Systems** (Bachelor, School of Information Technologies and Engineering), fall 2026–2027.

- Format: in-person ("offline") project presentation, **180 minutes**, **language of the exam: English**. **Internet is available** in the room, but the project must still start locally as a fallback.
- The team presents slides **and** demonstrates the working project.
- Team: 2 students + AI agent. **Work split:** the AI agent writes the code; the students review and refine it. Kazakh (and Russian) UI translations are drafted by the agent and reviewed by the students, who report corrections. **The presentation (slides, SWOT, competitors, diagrams) is made by the students; the agent focuses only on implementing the project** and does not work on slides unless asked.
- Exam date: **2026-12-22**. Time budget: about **15 hours per week per student** (roughly 65–70 person-hours in total from 2026-12-06). Scope is strict MVP; see the stage plan below.

### Stage plan (to 2026-12-22)

| Dates | Stage |
|---|---|
| Dec 7–9 | Scaffolding (Docker Compose, Django + DRF, React), auth and roles, core models, seed script, i18n skeleton |
| Dec 10–13 | Puzzles and interactive board with server-side check; classes (public and private, join + approve) and lessons |
| Dec 14–16 | Assignments with due dates and results; rating ledger and leaderboards; onboarding |
| Dec 17–18 | Search; admin panel |
| Dec 19–20 | Full translation pass (ru / kk / en); slides and diagrams |
| Dec 21 | Demo rehearsal, bug fixes, buffer |

### Current status

**Design integration.** Design 04 and 05 landed in PRs #20 and #21. Design 06 adds the 64 Squares identity, admin redesign, authentication dialogs and multiple placement goals. Session regression checks are in scripts/e2e/session.cjs. Back up the database before applying onboarding migration 0003. Rolling back that migration retains only the first goal. Next, audit search and rehearse the integrated demo in English. Read [docs/agent-handoff.md](docs/agent-handoff.md) before editing.

### Earlier milestones

**Interface stabilization, stage 2.1 (2026-12-20).** On `feature/ui-stabilization`, cut from `feature/translation-review` (PR #15, still open). Done: UI-01, 04, 05, 06, 10, 11, 15, 18 from `UI_UX_AUDIT.md`; details and remaining limits in `UI_FIXES_REPORT.md`, screenshots in `ui-audit-after/`. Codex accepted the visual part.

**Review fixes 2.1.1 and adaptive layout 2.2 (2026-12-20).** Same branch: Codex's four remarks (handled records, outdated results, puzzle picker, wording) and UI-02, 03, 07, 08, 09, 12; details in `UI_FIXES_STAGE_2_2.md`, screenshots in `ui-audit-stage-2-2/`. Codex accepted 2.1.1. Stage 2.3 is not approved.

**Review fixes 2.2.1 (2026-12-20).** Same branch: CR-05 (long names over assignment results), CR-06 (a late read undoing a later change), CR-07 (board below the window); details in `UI_FIXES_STAGE_2_2_1.md`.

**Merged on 2026-12-20 at the user's request:** `feature/translation-review` and `feature/ui-stabilization` went into `main` together. Codex had not yet reviewed 2.2.1 at the time of the merge. Do not reuse either branch. Merged as PR #16 (`main` at `54ed446`).

**Review fixes 2.2.2 (2026-12-20).** On `feature/ui-results-followup` from `main`: CR-05 for names up to 150 characters at every width, CR-08 (`npm test` broke the running Vite cache); details in `UI_FIXES_STAGE_2_2_2.md`. Accepted by Codex.

**Guest polish 2.3 (2026-12-20).** Same branch: tab icon (UI-14), static diagram on the guest home page (R-01), more long-name checks, English rehearsal; details in `reports/UI_FIXES_STAGE_2_3.md`. Codex accepted 2.2.2 and 2.3 in full; no further interface fixes are needed. Both go into `main` through one PR from `feature/ui-results-followup`, merged by the user; do not reuse the branch afterwards.

**Local exam demo (2026-12-20).** Next, rehearse in English on the exam computer using local Docker Compose. Verify offline startup with cached images and prepare a fresh assignment. Use an isolated test database for practice to preserve the demo account's first rated attempt.

**Design 01, club dashboard (2026-12-20).** On `feature/club-dashboard` from `main` (PR #18): new palette and type, side rail on ordinary signed-in pages (from 1024px), new home page for new and returning students; no API or rule changes. Details in `reports/UI_DESIGN_01.md`. Codex accepted the concept; **Design 01.1** (home page while the placement test is running, brand wrapping) is in `reports/UI_DESIGN_01_1.md`. Codex accepted 01.1. **Design 02** (guest home, log in and sign up, placement test and result) is implemented on the same branch: `reports/UI_DESIGN_02.md`. Codex accepted the look and found two defects (invitation lost through the header links, error language); fixed in **Design 02.1**, `reports/UI_DESIGN_02_1.md`. Codex accepted Design 02.1.

**Translation review (2026-12-20).** Codex and Claude Code reviewed all 555 UI strings in each of RU, KK and EN on `feature/translation-review`. All 15 Edge scenarios passed after fixing stale teacher request tabs and waiting for the board to accept moves. Placement failure messages were also checked in all three languages. The team can now review the wording in context. Create a fresh assignment during the exam as both existing deadlines are before Dec 22. No new features approved.

**Previous milestone (2026-12-20).** Class catalog, small logic fixes and password change completed.

**Branches.** The dashboard work follows PR #18. Use separate clean checkouts for parallel work. The owner handles merges unless explicitly delegated.

**Merged on 2026-12-19 at the user’s request:** PR #14 (`feature/placement-integrity`) is in `main` at `e152f76`. The 15 Edge runs covered placement, practice, classrooms, network recovery and administration in RU/KK/EN. See PROJECT_REVIEW.md and scripts/e2e/README.md. Do not reuse the merged branch.

**Done (demo items from section 5):**
- 1 Registration, login, roles, teacher request: done
- 2 Onboarding: questionnaire + 3 test puzzles → initial rating, level, recommended courses: done
- 3 Private class (code / link, accept or reject): done; QR is not built (optional)
- 4 Public course (levels, ordered lessons, puzzles after each lesson, progress): done
- 5 Puzzle on the interactive board with server-side check: done
- 6 Assignments with due dates, per-student results table for the teacher: done
- 7 Rating: global Elo rating and ledger, class leaderboard (tab on every class) and class-to-class comparison (`/leaderboard` page): done
- Search over classes, puzzles and teachers (`/search`, box in the header): done
- Admin panel (`/admin`): overview, users, classes, lessons, puzzles, teacher requests: done
- Paid-part stub: Free / Premium plans with a demo upgrade (`/premium`); private classes need Premium to join: done
- Multilanguage: all three UI dictionaries reviewed. Lesson content and authored puzzle titles remain in English (6.8).

**Roadmap (proposed to the user 2026-12-19; only stage 1 is approved, ask before each next one):**
1. Class catalog with visible private classes, small logic fixes, password change: **done**
2. Notifications: join requests and answers, new assignments, teacher role
3. Student progress: rating chart, streak, activity calendar, strong and weak themes
4. Puzzle of the day, open to guests
5. Class life: announcements, QR code, weak themes of the class for the teacher
6. Character: avatar, XP, piece badge (needs OQ-7)
7. If time allows: course certificate, "work on mistakes", simplified underdog (OQ-4)

No new features after the evening of 2026-12-21, only fixes.

**Next steps**
1. Follow the parallel design assignments above, then rehearse in English with a fresh assignment on the local demo stack.
2. Keep OQ-4, OQ-7 and OQ-8 frozen pending a separate product decision.

**Known gaps and to-dos:**
- Students should confirm Kazakh chess terms and report any wording corrections.
- Not built: QR codes, class materials (files), announcements, guest mode (Phase 2).
- No CI; run the backend tests and `npm run check:i18n` before every commit.
- After pulling: `docker compose up -d --build` (migrations run on start). **Never run `seed_demo --reset`, `flush` or `docker compose down -v` on the user's database unless the user asks for exactly that** (section 11, Database).
- Demo students are active until 2027-01-01 in the user's database. To refresh them later: `docker compose exec backend python manage.py refresh_demo_activity` (only adds attempts for demo accounts).
- Review backlog, if time allows: CI, login throttling, N+1 queries in `GET /api/assignments/`. Not before the exam: OQ-4, OQ-7, themes as a separate table, splitting the circular imports between puzzles, classes and onboarding.

### Grading (40 points total)

| Part | Requirement | Points |
|---|---|---|
| Presentation | Topic, Aim, Objectives (3–5), Competitive Analysis (2–3 competitors), SWOT, Use-Case Diagram (3+ actors, 5+ use cases), ER Diagram (5+ entities with PK and FK) | 15 |
| Demo | More than 5 functionalities | 10 |
| Demo | Multilanguage support: at least 2 languages, correct switching, consistent UI translation | 5 |
| Demo | Search: accurate results, handles 2–3 entity types, clean UI | 5 |
| Demo | Admin panel: CRUD operations, role-based access, functional and organized layout | 5 |

**Every design decision should be checked against this table.** Features that do not help the demo or the presentation are lower priority.

---

## 4. Roles and permissions

| Role | Description | Key permissions |
|---|---|---|
| Guest | Not logged in | Quick platform guide; a few sample puzzles (no saved progress, no rating); register / log in |
| Student | Default role after registration | Join public classes; request to join private classes (code / link / QR); solve tasks; see own progress, rating, streak, calendar; edit profile and avatar |
| Teacher | Role granted by an admin after a request | Everything a student can do, plus: create **private** classes (public classes are admin-only), approve or reject join requests, publish materials, lessons (lectures) and assignments, create puzzles, see class results |
| Admin | Platform administrator | Full CRUD on users, classes, lessons, tasks; the only role that creates **public** classes; review teacher requests; manage roles; moderate content |

Rules:
- All permission checks are enforced **on the backend**, never only in the UI.
- A user becomes a teacher only through an **admin-approved request**.

---

## 5. Features and priorities

### MVP (must be demoable)

| Feature | Exam item it supports |
|---|---|
| Registration, login, roles | Functionality, Admin panel |
| Onboarding (questionnaire + test puzzle, starting rating) | Functionality |
| Classes: public (leveled courses) and private (code / link / QR + approve or reject) | Functionality |
| Materials, lectures and assignments (Teams-like) | Functionality |
| Interactive chess puzzles | Functionality |
| Rating with graded tasks | Functionality |
| UI in 3 languages (Russian, Kazakh, English) | Multilanguage |
| Search | Search |
| Admin panel | Admin panel |

### Phase 2 (after MVP is stable)

- Character (hero's journey): avatar upload, chess-piece level badge, XP
- Underdog system (see section 6.5)
- Streak (flame) and GitHub-style activity calendar
- Guest mode with guide and sample puzzles
- Notifications

### Out of scope (for now)

- Real payments (stub only)
- Playing full games against an engine or other users
- Native mobile apps
- Telegram bot or Telegram Mini App (the product is a responsive web platform only; a Mini App wrapper may be mentioned as future work in the presentation)

### Demo functionality list (decided, OQ-3)

The exam needs **more than 5 demoable functionalities**. Search, admin panel and multilanguage are graded separately and are not counted here.

1. Registration, login, roles, teacher request
2. Onboarding: questionnaire + test puzzle → initial rating and level
3. Private class: join by code / link (QR optional), teacher accepts or rejects
4. Public course: levels, ordered lessons, puzzles after each lesson
5. Solving a puzzle on the interactive board with server-side check
6. Assignments with due dates, per-student results for the teacher
7. Rating: class leaderboard and class-to-class comparison
8. *(reserve, only if time allows)* Streak and activity calendar

---

## 6. Domain rules

### 6.1 Onboarding and initial rating
1. At registration the user fills a **short questionnaire**, then solves **3 test puzzles** of increasing difficulty.
2. Every new user starts with **1500** rating points (config constant).
3. Each **failed test puzzle** counts as one mistake (same rule as 6.3: the first wrong move fails the puzzle) and subtracts **200** points (config constant). The initial rating is therefore between 900 and 1500. Onboarding puzzles do not go through the Elo formula.
4. The result also sets the user's starting **level** (config thresholds): **beginner** < 1200, **intermediate** 1200–1399, **advanced** ≥ 1400. The level decides which tasks and public courses are recommended.

**Decided 2026-12-15 (in code: `apps/onboarding`):**
- A new account lands on the placement test after registration. It can be **skipped** and taken later from the profile or the home page, but **only once** and only **before the first rated puzzle attempt**. Accounts that existed before the feature (and the demo accounts) count as done.
- Questionnaire: **experience** (new / rules / regular / club) and **goals**, one or more of basics / tactics / endgame / tournaments (changed 2026-12-21). Stored with the test; they do not change the rating, they only order the **recommended public courses** (level match first, then the number of matching goal keywords).
- The three puzzles are shown together and can be solved **in any order**; an unfinished one resumes where it stopped (changed 2026-12-21).
- The 3 puzzles are picked **at random**, one from each band in `ONBOARDING_BANDS` (900–1100, 1300–1500, 1700–1900), from Lichess puzzles the user has not tried. Only the first attempt at each counts; test attempts are never Elo-rated. A test puzzle opened from anywhere counts as a test attempt.
- When the third puzzle is finished, one `RatingEvent` with reason `onboarding` and delta `-200 × mistakes` is written (even 0, for the audit trail).
- The level shown in the profile is always computed from the current rating (`User.level`); the test stores the starting level.

**Changed 2026-12-19:**
- **No level without evidence:** `User.level` is null ("not determined yet") until the test is finished. The first rated puzzle closes the test (`onboarding = calibrating`); after `LEVEL_MIN_RATED` = 10 rated puzzles the status becomes `done` and the rating gives the level. While it is unknown, beginner courses are recommended.
- **While the test is running, rated puzzles are blocked** (409 `onboarding_in_progress`), so the initial rating is always 900–1500.
- A new user who came by a class invite (`/join/<code>`) returns to the invite after registration; the test is offered on the join and home pages.

### 6.2 Classes
**Private class**
- Created by a teacher. Students join by **code, link or QR code**, or from the catalog (below).
- A join creates a **pending request**. The teacher (class creator) can **accept or reject** it.
- **The card of a private class is visible to every logged-in user** (changed 2026-12-19: before, a class could be found only by its code, and nothing in the app told where to get one). Title, description, teacher, number of students and lessons, and average rating are shown in the catalog, the search and the class comparison, with a lock. Lessons, assignments, the leaderboard, the member list and the join code stay closed (404) until the request is accepted.
- Anybody may send a request from the card; a free student sees a Premium banner instead (6.9). The code and the link remain as the teacher's direct invite.
- A student can **withdraw** a pending request. A **declined** request stays in "My classes" for `JOIN_REJECTED_DAYS` = 7 days; the student may ask again after `JOIN_RETRY_HOURS` = 24. The owner can still **accept a declined** student (wrong click). The owner sees the rating and level of the applicant and the number of new requests on the class card.
- Teams-like features: announcements/feed, materials (files, links), **lessons (lectures)**, assignments with due dates, results per student.

**Assignments** (decided 2026-12-08)
- Only in **private** classes; the class owner (or an admin) creates, edits and deletes them. Up to 20 puzzles each, a title, optional Markdown instructions and a due date.
- A puzzle counts as done if the student solved it **at any time**, even before the assignment was given (no re-solving; rating is still only for the first attempt, 6.3).
- Work after the due date is **still accepted** and marked as **late** (the first success came after `due_at`).
- The teacher sees a table: approved students × puzzles; each cell is not started / started / failed / solved on the first try / solved after retries, plus a late mark.

**Public class**
- Open to anyone, no approval needed.
- Split into **levels**; works as a **tutorial-style course** (lessons in order, puzzles after each lesson, progress tracking).
- Does not focus on individual students.
- Created and edited **only by admins** (OQ-13). Demo public courses come from the seed script.

**Lessons (lectures)** (OQ-14)
- "Lecture" and "lesson" are one entity, `Lesson`, used in both public and private classes.
- Content is **Markdown** (text, links; videos as links, no embedding). Render it safely (sanitize HTML).
- A fenced block marked `fen` (```` ```fen ```` with a FEN string inside) renders as a **static board diagram**. Invalid FEN shows an error placeholder, not a crash.
- No WYSIWYG editor: a Markdown textarea with a preview.
- A lesson with puzzles is done when all of them are solved; a lesson without puzzles is done when the student marks it as read (`LessonRead`).

### 6.3 Tasks (puzzles)
- Interactive board: the student makes moves, the system checks them against the stored solution.
- Validation of chess rules and the solution check must be **authoritative on the server** (the client only helps the UX). Do not send full solutions to the client before the task is solved.
- Tasks have a **difficulty grade**. Which tasks a user sees depends on the **user's level or the class level**.

**Format and rules (decided, OQ-1):**
- A task is a position in **FEN** plus a solution as a sequence of moves in **UCI** (for example `e2e4`). Student moves and opponent replies alternate; after each correct student move the server returns the opponent's reply. The full solution never goes to the client.
- **Teacher creation flow:** a form where the teacher pastes the FEN and the solution moves, with a live board preview. The server validates the FEN and that every move is legal (`python-chess`) before saving. No drag-and-drop position editor.
- **Attempts (chess.com style):** the first wrong move fails the task and costs rating. The student may retry, but retries do not change the rating. **No hints** in the MVP.

**Changed 2026-12-19:**
- **Opening a puzzle is not an attempt.** The client creates the attempt with the first move; `GET /api/puzzles/<id>/` returns the open attempt, if any.
- **Teacher-made puzzles are never rated** (their difficulty is typed by hand, so they could give out points) and are not offered by "next puzzle". They also do not make a student "active" (6.4).
- **Hints stay hidden until a finished attempt:** themes, the Lichess game link, and the real title of a Lichess puzzle (students see `Puzzle #<id>`). Teachers and admins see titles and themes in lists, because they pick puzzles; search results show the real title.

- **The solution** can be seen move by move after a finished attempt: always after solving, and after a failed attempt too, unless the puzzle is in an assignment of the student that is not due yet (otherwise one could fail once and copy the answer; the Lichess link is hidden as well).
- **"Next puzzle" inside a lesson or an assignment** goes to the next unsolved puzzle of that set, not to a random one.
- **Teachers edit and delete their own puzzles** (`/puzzles/mine`) with the admin rules of section 8. The author's own tries do not lock a puzzle; they are removed when the position changes.

**Content source (decided, OQ-9):**
- Puzzles come from the **Lichess puzzle database** (CC0 license): FEN, moves, difficulty rating, themes. A seed/import script loads a subset of about 200 puzzles, kept in the repo as a small fixture file.
- Note on the Lichess format: its FEN is the position **before** the opponent's move, and the first move in its move list is the opponent's. The import script must apply that first move so the stored FEN is the position the student solves from.
- Lessons: 2–3 short lessons in English, written by the team (AI-assisted), enough to demo a public course.

### 6.4 Rating
- **One global rating per user** (OQ-5). Each rating event is tagged with an optional class, so class leaderboards can be computed.
- **Formula: Elo** against the task's difficulty rating (Lichess puzzles already have one). Expected score `E = 1 / (1 + 10^((R_task − R_user) / 400))`; solved → `delta = K × (1 − E)`, failed → `delta = K × (0 − E)`; **K = 32** (config constant). Round to an integer. Only the first attempt at a task is rated (6.3). Task ratings do not change.
- **Class leaderboard:** ranks approved members of one class by their global rating. Members **without a known level** (6.1) are listed last without a place and do not count in the class average: otherwise skipping the placement test (1500) would beat taking it (900–1500).
- **Between classes:** compare classes by the **average rating per active member** (not the sum, so large classes do not always win). **Active member** (OQ-6): an approved member with at least one rated attempt in the last **14 days** (config constant). Classes with no active members are listed last, without an average.
- **Class tag** (decided 2026-12-08): a puzzle opened from a lesson or an assignment (`?lesson=` / `?assignment=` on the puzzle page) tags the attempt and its rating event with that class, but only if the puzzle belongs to that lesson or assignment and the student is an approved member. Opened from anywhere else: no tag. The class leaderboard shows the points each member earned in that class in the last 14 days.
- **Visibility of the comparison** (decided 2026-12-08, widened 2026-12-19): every class is listed, private ones too; the title leads to its page, where an outsider sees only the card (6.2).
- Keep the rating logic in one isolated module with **unit tests**. Store changes as an append-only ledger of rating events so the rating can be audited and recomputed.

> **Sections 6.5–6.7 are Phase 2 and FROZEN** until the MVP is done (re-check on 2026-12-18). Do not implement them before that. Exception: if reserve demo item 8 is reached, implement only the simple streak rule from 6.7.

### 6.5 Underdog system (DRAFT, needs careful design with the user, OQ-4)
Goal: users at the bottom of the rating should stay interested, so they get **extra chances to earn points**, for example a choice between a task at their level or a harder task for more points.

The logic must be well thought out. Points to design and agree on before implementing:
- Who counts as "at the bottom" (for example, the bottom third of a class by rating among active members).
- Exact choice mechanics and the point multiplier, with a **hard cap**.
- **Abuse protection:** nobody should gain by deliberately staying low (sandbagging). Ideas: base eligibility on activity, limit how often the bonus can be used, cap the total bonus.
- Penalty rules for failing the harder task.
- Everything must be configurable (constants in one config) and covered by tests.

### 6.6 Character, XP and levels (hero's journey)
- At registration the user creates a **character**: a username, plus **their own uploaded avatar** (validate file type and size; presets may be added later).
- The user develops the character while learning. Two **separate** systems:
  - **XP / character level:** personal progress, **never decreases**.
  - **Rating:** competitive, used for leaderboards, can go up and down.
- Character level is shown as a **chess-piece badge next to the username**. Draft order: Pawn → Knight → Bishop → Rook → Queen → King. XP thresholds are TBD (OQ-7).

### 6.7 Streak and activity calendar
- **Streak** (flame icon, like TikTok or Duolingo): counts consecutive days with at least one qualifying action (draft: solving at least one puzzle).
- **Activity calendar**: GitHub-style heatmap of activity per day.
- Day boundaries use the **user's timezone** (the users are in Kazakhstan, but store the timezone anyway).
- Open details: what counts as activity, streak freeze or recovery (OQ-8).
- **Fallback rule for reserve demo item 8:** the streak grows on any day with at least one solved puzzle; no freeze, no recovery.

### 6.8 Languages
- The **interface** is available in **Russian, Kazakh and English**. No hardcoded UI strings: use translation keys and per-language files. A language switcher must be visible, and the choice is saved in the user profile.
- **Lessons and tasks content** is in English only (Lichess puzzles + team-written lessons, see 6.3). Content translation is not needed now. Puzzle theme names may be translated through UI keys.
- UI glossary (EN / RU / KK). Student / ученик / оқушы, public course / открытый курс / ашық курс, private class / закрытый класс / жабық сынып, puzzle / задача / есеп, assignment / задание / тапсырма, move / ход / жүріс, attempt / попытка / талпыныс, placement test / вступительный тест / кіріспе тест. Keep Free and Premium as plan names.

### 6.9 Paid part (STUB)
- Private classes with teachers are the paid product, but there is **no real payment**.
- Implement only a simple flag (for example `access_tier: free | premium`) and a mock "upgrade" flow, so the business model can be shown in the demo.
- Do not integrate any payment provider.

**Decided 2026-12-15 (in code):**
- `User.access_tier` (`free` / `premium`) and `premium_since`. Price shown: `PREMIUM_PRICE` = 4990 `PREMIUM_CURRENCY` = KZT per month (settings); nothing is charged.
- What premium does: a **student** needs it to **ask to join a private class** (`403 premium_required`); the join page shows the class and a "Get Premium" button instead. Teachers and admins never need it; public courses are free for everyone.
- Cancelling (back to Free) keeps the classes the student has already joined; only new requests need premium.
- The "checkout" is one button "Get Premium (demo)" on `/premium` (no card fields); it switches the plan at once and returns to `?next=` (the join page). An admin can also switch the plan in the user form.
- Demo seed: aigerim and dmitry (members of group A) are premium, the other students are free (show the upgrade on alex).

---

## 7. Search (decided, OQ-2)

The exam requires accurate search over **2–3 entity types** with a clean UI.

- Entity types: **classes/courses** (title, description), **tasks** (title, themes), **teachers** (username).
- UI: one search field; results split into three tabs with counts.
- Backend: simple case-insensitive field search in PostgreSQL; respect visibility (do not leak private classes the user cannot see). Design it so that adding an entity type is easy.

**In code (2026-12-15, `apps/search`):**
- `GET /api/search/?q=` returns every type at once: `{"query", "results": {"classes"|"puzzles"|"teachers": {"count", "items"}}}`; `count` is the total, `items` the first `SEARCH_LIMIT` (20). Queries shorter than `SEARCH_MIN_QUERY` (2) return nothing.
- Each type is a provider function in `services.PROVIDERS` plus a serializer in `views.SERIALIZERS`: adding a type means adding one of each.
- Classes: title or description; every class, private ones as a locked card (6.2).
- Puzzles: title, theme or exact Lichess id (the solution is never returned).
- Teachers: users with the teacher role, by username; each comes with all their classes (there is no teacher profile page).
- Ranking: names that start with the query first, then the rest, alphabetically.
- UI: a box in the header opens `/search?q=`; on the page the query updates as you type (300 ms pause); tabs with counts; with no tab chosen the first tab with results opens.

---

## 8. Admin panel

Requirements from the exam: **CRUD operations, role-based access, functional and organized layout.**

- CRUD for users, classes, lessons/materials, tasks.
- Review and approve or reject **teacher requests**.
- Change user roles.
- Only users with the admin role can access it (enforced on the backend).

**In code (2026-12-15, `apps/adminpanel`, React pages under `/admin`):**
- Layout: a side menu with Overview (counts), Users, Classes, Lessons, Puzzles, Teacher requests. Every list has a search box, filters and pages of 20; filters live in the URL.
- **Users:** create (any role, password required), edit username, email, role, language, active flag, reset password; delete. The rating is never edited by hand (ledger, 6.4). Rules: an admin cannot change their own role, deactivate or delete themself (`admin_self_change`); a user who owns classes cannot be deleted or made a student (`user_owns_classes`, delete the classes first). Making someone a teacher or admin approves their pending teacher request; the admin role also sets `is_staff`/`is_superuser` for the Django admin fallback. Deactivated users cannot log in.
- **Classes and lessons:** admin-wide lists (private classes included, with join codes and pending requests). Create, edit and delete reuse the normal class and lesson pages and endpoints, which already allow admins.
- **Puzzles:** the admin list shows solutions; edit title, rating, themes, and the position and solution only while nobody but the author has tried the puzzle (`puzzle_has_attempts`); delete only a puzzle without such attempts, lessons, assignments or placement tests (`puzzle_in_use`). Create reuses the teacher form.

---

## 9. Tech stack

**Decided (2026-12-06, OQ-11).** Do not change it without asking the user.

| Layer | Choice |
|---|---|
| Backend | Python, Django + Django REST Framework |
| Chess logic (authoritative) | `python-chess` on the server |
| Frontend | React (Vite) |
| Board UI | `react-chessboard`; `chess.js` on the client for UX only (legal-move highlighting), never trusted |
| UI i18n | `i18next` / `react-i18next`, one file per language (ru, kk, en) |
| Database | PostgreSQL |
| Run | Docker Compose: one command starts db, backend and frontend |
| Admin panel | Custom React pages on top of DRF (this is what is graded); Django admin only as an internal fallback |
| Auth | Django **session** authentication (HttpOnly session cookie + CSRF token); no JWT |

---

## 10. Data model

The exam needs **5+ entities with PK and FK**. These 14 tables exist in the database; the full ER diagram with every column is in `docs/er-diagram.md` (Mermaid). Update both together with the models.

| Entity | Key fields | Relations (FK) |
|---|---|---|
| User | id (PK), username, email, password_hash, role, language, timezone, avatar, rating, onboarding (pending/skipped/calibrating/done), access_tier (free/premium), premium_since, created_at | — |
| OnboardingTest | id (PK), experience, goals, status, mistakes, initial_rating, level, started_at, finished_at | user_id → User (unique) |
| OnboardingTask | id (PK), position | test_id → OnboardingTest, task_id → Task, attempt_id → Attempt (nullable) |
| TeacherRequest | id (PK), status, created_at | user_id → User, reviewed_by → User |
| Class (model Classroom) | id (PK), title, description, type (public/private), join_code, level | owner_id → User |
| ClassMembership (model Membership) | id (PK), status (pending/approved/rejected), created_at, decided_at | class_id → Class, user_id → User |
| Lesson | id (PK), title, content (Markdown), level_no (nullable, public courses only), position | class_id → Class |
| LessonRead | id (PK), created_at | lesson_id → Lesson, user_id → User |
| LessonTask | id (PK), position | lesson_id → Lesson, task_id → Task |
| Task | id (PK), title, difficulty, position_fen, solution_moves, themes, source (lichess/teacher), source_id, source_url | created_by → User (nullable for imported) |
| Assignment | id (PK), title, description, due_at, created_at | class_id → Class, created_by → User |
| AssignmentTask | id (PK), position | assignment_id → Assignment, task_id → Task |
| Attempt | id (PK), status (in_progress/solved/failed), ply, is_rated, rating_delta, created_at, finished_at | user_id → User, task_id → Task, class_id → Class (nullable, the class tag) |
| RatingEvent | id (PK), delta, rating_after, reason, created_at | user_id → User, class_id → Class (nullable), attempt_id → Attempt (nullable) |

**Planned, not in the database (do not draw them in the ER diagram):** CharacterProfile (XP, piece level, streak; Phase 2), ActivityDay (calendar; Phase 2), Notification (Phase 2), Material (class files and links; not built).

---

## 11. Repository structure and commands

### Layout

```
docker-compose.yml        db (PostgreSQL 17) + backend + frontend
.env.example              optional overrides; the real .env is never committed
scripts/db/               backup.sh, restore.sh (run inside the db container)
backups/                  database backups (gitignored: they contain user data)
backend/                  Django + DRF (Python 3.12, runs in Docker)
  config/                 settings.py (all config from env vars), urls.py
  apps/accounts/          User model, auth API, teacher requests, role permissions
  apps/core/              health/CSRF endpoints, API error format, seed_demo command
  apps/rating/            Elo formula (elo.py), RatingEvent ledger, apply_change (the only rating writer)
  apps/puzzles/           Task + Attempt models, chess_logic.py (python-chess checks), import_puzzles
    fixtures/             lichess_puzzles.csv: 200 Lichess puzzles (CC0), ratings 600–2200
  apps/classes/           Classroom (= "Class"), Membership, Lesson, LessonTask; leaderboard.py (6.4);
                          seed.py (demo classes), seed_rating.py (demo rating history)
  apps/assignments/       Assignment, AssignmentTask; results per student (services.py); seed.py
  apps/onboarding/        OnboardingTest, OnboardingTask: placement test, initial rating, course recommendations
  apps/search/            global search: one provider per entity type (services.PROVIDERS)
  apps/adminpanel/        admin-only API: stats, users, admin-wide lists, puzzle editing (section 8)
  entrypoint.sh           migrate, seed_demo (only fills an empty database), runserver
frontend/                 React (Vite)
  src/i18n/               i18next setup + locales/{ru,kk,en}.json
  src/api/client.js       fetch wrapper: session cookie + X-CSRFToken
  src/hooks/useLoad.js    loading / data / error of one request; use it with components/LoadError.jsx (Retry)
  src/hooks/useDisclosure.js, useMediaQuery.js  header menus (Escape, outside click, navigation) and the narrow layout
  src/hooks/useShell.js          side rail or top header; the full-width routes are listed here
  src/assets/                    images bundled by Vite (the home page knight)
  src/hooks/useBoardRoom.js      measured height for the puzzle board
  src/components/ChessBoard.jsx  react-chessboard wrapper: drag or click to move, promotion picker
  src/components/Markdown.jsx    lesson content (react-markdown, no raw HTML); ```fen blocks become boards
  src/components/, src/pages/
  scripts/check-i18n.mjs  checks matching keys, non-empty strings and interpolation variables
```

New backend apps go in `backend/apps/<name>/` with `label = "<name>"`.

### Commands

| Task | Command |
|---|---|
| Start everything | `docker compose up --build` → frontend http://localhost:5173, API http://localhost:8000/api/health/ |
| Stop | `docker compose down` (never add `-v`: it deletes the database) |
| Make migrations | `docker compose exec backend python manage.py makemigrations` |
| Backend tests | `docker compose exec backend python manage.py test` |
| Django shell | `docker compose exec backend python manage.py shell` |
| Back up the database | `docker compose exec db sh /scripts/backup.sh [name]` → `backups/<name>.sql` |
| Restore a backup | `docker compose exec db sh /scripts/restore.sh <name>`, then `docker compose restart backend` (saves the current data first) |
| Seed demo data | automatic on the first start; `seed_demo` does nothing when the database has any user (demo logins are listed in `backend/apps/core/management/commands/seed_demo.py`) |
| Make demo students active again | `docker compose exec backend python manage.py refresh_demo_activity` (only adds attempts for `@demo.local` students without one this week) |
| Start over with demo data | `docker compose exec backend python manage.py seed_demo --reset` (**deletes ALL data**, asks for the database name; back up first) |
| Re-import puzzles | `docker compose exec backend python manage.py import_puzzles [file.csv]` (Lichess CSV format; adds missing puzzles and keeps existing ones; `--update` overwrites them) |
| Create admin user | `docker compose exec backend python manage.py createsuperuser` (a superuser gets the `admin` role) |
| Check translation keys | `cd frontend && npm run check:i18n` |
| Frontend tests | `docker compose exec frontend npm test` |
| Frontend build | `cd frontend && npm run build` |

Python is not installed on the host machine; run all backend commands inside the `backend` container. The dev server does not always notice **new** Python files (Windows bind mount): after adding a module, run `docker compose restart backend`.

### Database
- The PostgreSQL volume `chess-platform_pgdata` is the **single source of truth**. It survives rebuilds and `docker compose down`. The seed only fills an empty database and never changes existing rows.
- Each student has their own local database. To work with the same data, send a backup file and restore it (never through git: it contains emails and password hashes).
- New demo data for an existing database is entered through the UI or written as a data migration, never by re-running the seed.
- Agents test on the test database (`manage.py test`) or on a separate Compose project (`docker compose -p <other name>`), and clean up anything they create in the real one.
- Usernames cannot contain `@` (`username_has_at`): people log in by username or email, so a username must never look like an email. Login looks for the email first.
- **No duplicates, enforced by database constraints:** username and email (case-insensitive), class title per owner, lesson and assignment title per class (case-insensitive), one membership per class and user, one pending teacher request per user, Lichess id per puzzle. A private class always has a join code, a public course never. The same puzzle by the same teacher (position + solution) is refused in `create_task`. Form errors: `title_taken`, `puzzle_duplicate`; simultaneous identical requests get 409 `duplicate_record`.

### How the pieces connect
- The browser only talks to Vite (port 5173). Vite proxies `/api` and `/media` to Django, so session and CSRF cookies are same-origin and no CORS setup is needed.
- Unsafe requests (POST/PUT/PATCH/DELETE) send the `X-CSRFToken` header; `GET /api/csrf/` sets the cookie if it is missing.
- DRF default: session authentication, `IsAuthenticated` permission. Public endpoints must opt out explicitly with `AllowAny`.
- **Error format** (`apps/core/exceptions.py`): `{"code": "..."}`, or for validation `{"code": "validation_error", "fields": {"email": ["email_taken"]}, "errors": []}`. The frontend maps every code to `errors.<code>` (`src/api/errors.js`), so each new code needs a key in all three locale files.
- Django drops `Meta.ordering` in queries with `Count()` and other aggregates: always add an explicit `order_by()` there.
- Business rules live in `services.py` of each app (views stay thin); state conflicts raise `Conflict(code="...")` → HTTP 409.
- Role checks: `apps/accounts/permissions.py` (`IsPlatformAdmin`, `IsTeacherOrAdmin`). The React `RequireAuth` guard only hides pages; the API is the real check.
- Vite in Docker uses file polling (`VITE_USE_POLLING`), because file events from a Windows host do not reach the container.

### API so far
| Endpoint | Who | Purpose |
|---|---|---|
| `POST /api/auth/register/` | anyone | create a student and log in |
| `POST /api/auth/login/` | anyone | log in by username or email |
| `POST /api/auth/logout/` | anyone | end the session |
| `POST /api/auth/password/` | logged in | `{current_password, new_password}`; keeps this session, ends the others |
| `GET /api/auth/me/` | anyone | `{"user": {...}}` or `{"user": null}` |
| `PATCH /api/auth/me/` | logged in | update `language`, `timezone` |
| `GET /api/onboarding/` | logged in | onboarding `status`, `can_start`, the test with per-puzzle results, `recommended` courses, fresh `user` |
| `POST /api/onboarding/` | logged in | `{experience, goals: [...]}` → start the test (3 puzzles); 409 `onboarding_unavailable` if not allowed |
| `POST /api/onboarding/skip/` | logged in | skip for now (only while `pending`) |
| `GET /api/plan/` | logged in | `access_tier`, `premium_since`, `needs_premium_to_join`, `price`, `currency`, `user` (6.9 stub) |
| `POST /api/plan/upgrade/`, `/api/plan/cancel/` | logged in | switch to Premium / Free at once, no payment; 409 `plan_unchanged` |
| `GET/POST /api/teacher-requests/mine/` | logged in (POST: students) | latest own request / submit one |
| `GET /api/admin/teacher-requests/?status=` | admin | list requests |
| `GET /api/admin/stats/` | admin | counts for the overview |
| `GET/POST /api/admin/users/?q=&role=&page=` | admin | list / create users |
| `GET/PATCH/DELETE /api/admin/users/<id>/` | admin | one user; rules in section 8 |
| `GET /api/admin/classes/?q=&type=&page=`, `GET /api/admin/lessons/?q=&class=&page=` | admin | every class / lesson (edit through the normal endpoints) |
| `GET /api/admin/puzzles/?q=&source=&page=`, `GET/PATCH/DELETE /api/admin/puzzles/<id>/` | admin | puzzles with solutions; edit and delete with the usage rules in section 8 |
| `POST /api/admin/teacher-requests/<id>/approve/` and `/reject/` | admin | review; approval makes the user a teacher |
| `GET /api/puzzles/?min_rating=&max_rating=&status=&page=` | logged in | paginated list (20) with `my_result`; `status` is `new`, `started`, `solved` or `failed`; never the solution |
| `POST /api/puzzles/` | teacher, admin | create a puzzle: `title, difficulty, position_fen, solution` (UCI, starting with the student's move), `themes` |
| `GET /api/puzzles/next/` | logged in | an untried Lichess puzzle near the user's rating, or `{"task": null}`; with `?lesson=` or `?assignment=` and `&after=<puzzle id>`: the next unsolved puzzle of that set, `all_solved` when it is finished |
| `GET /api/puzzles/<id>/solution/` | logged in | `steps` (uci, san, fen) after a finished attempt; 403 `solution_locked` |
| `GET /api/puzzles/mine/`, `GET/PATCH/DELETE /api/puzzles/mine/<id>/` | teacher, admin | own puzzles with solutions and usage |
| `GET /api/puzzles/<id>/` | logged in | puzzle data, `position_fen`, the open `attempt` (or null), `is_rated` (would the next attempt count), `solution` (`available`, `in_assignment` or null); title, `themes` and `source_url` are hidden until a finished attempt |
| `POST /api/puzzles/<id>/attempts/` | logged in | sent with the first move: resume the open attempt or start one (optional `lesson` or `assignment` id sets the class tag); returns `fen`, `is_rated` |
| `POST /api/attempts/<id>/moves/` | the attempt's owner | `{"uci": "e2e4", "expected_ply": 0}` → `correct`, opponent `reply`, `attempt`, new `rating`, `level`, `onboarding`. A stale optional ply returns 409 `position_changed`. Recover via puzzle detail (open `attempt` or matching `last_finished`) and profile. |
| `GET /api/classes/?scope=mine` (or `public`, `private`) | logged in | my classes (owned, member, pending, recently declined) or the catalog; each card has `my_status`, `can_open`, `premium_required`, `retry_at`, `average_rating`, `pending_count` (managers) |
| `POST /api/classes/` | teacher, admin | create; `type: public` is admin-only (403 `public_class_admin_only`); private classes get a `join_code` |
| `GET/PATCH/DELETE /api/classes/<id>/` | anyone logged in / owner or admin | GET is the card of any class; what is inside a private class is 404 for non-members; `join_code` only for managers; `type` cannot change |
| `POST /api/classes/<id>/join/`, `/leave/` | logged in | join a public course at once or ask to join a private class (403 `premium_required`, 409 `join_retry_later`); leave, or withdraw a pending request |
| `GET/POST /api/join/<code>/` | logged in | the teacher's invite: the card of a private class by its code / send a join request (same rules) |
| `POST /api/classes/<id>/regenerate-code/` | owner, admin | new join code; the old one stops working |
| `GET /api/classes/<id>/members/?status=` | owner, admin | members and requests |
| `POST /api/memberships/<id>/approve/`, `/reject/`; `DELETE /api/memberships/<id>/` | owner, admin | decide a pending request (approve also works for a declined one); remove a member |
| `GET/POST /api/classes/<id>/lessons/` | viewer / owner or admin | lessons with `done` progress / create (`title, content, level_no, task_ids`) |
| `GET/PATCH/DELETE /api/lessons/<id>/` | viewer / owner or admin | lesson with its puzzles, `done` and previous/next ids |
| `POST /api/lessons/<id>/read/` | viewer | mark a lesson without puzzles as read |
| `GET /api/classes/<id>/leaderboard/` | viewer | approved members by rating: `rank`, `rating`, `active`, `class_points` (14 days) |
| `GET /api/classes/ranking/` | logged in | every class: `rank`, `average_rating` of active members (null → listed last), `active_count`, `members_count`, `can_open`, `is_mine` |
| `GET /api/search/?q=` | logged in | classes, puzzles and teachers matching `q`, each `{count, items}`; private classes as locked cards (section 7) |
| `GET /api/assignments/` | logged in | assignments from classes I teach or am an approved member of, nearest due date first |
| `GET/POST /api/classes/<id>/assignments/` | viewer / owner or admin | list / create (`title, description, due_at, task_ids`); public classes → 409 `assignments_private_only` |
| `GET/PATCH/DELETE /api/assignments/<id>/` | viewer / owner or admin | assignment with puzzles; a student gets `my_progress` and a `result` per puzzle, the teacher gets `class_progress` |
| `GET /api/assignments/<id>/results/` | owner, admin | the results table: one row per approved student, one cell per puzzle |

### Still to add
- `docs/` is the students' area for presentation artifacts (section 3). `docs/er-diagram.md` is generated from the models by the agent.

---

## 12. Conventions and quality rules

- Never hardcode UI strings; always use translation keys.
- All business rules (rating, underdog, streak, XP) live on the **backend** and are covered by **unit tests**. Tunable numbers are config constants, not magic numbers.
- Validate all input on the server. Validate uploads (type and size).
- Enforce permissions on the backend for every endpoint.
- Keep commits small and messages clear (English). Two developers work in parallel, so use feature branches and avoid editing the same files without telling the user.
- Do not add heavy dependencies without asking.
- Keep this file and the `docs/` diagrams in sync with the code.
- Agent reports, code reviews and audit screenshots go into `reports/`, a local folder that ignores itself. Never commit them; the report names mentioned in section 3 are not in the repository.

### Definition of done for the exam demo
- [x] More than 5 functionalities work end to end in the demo
- [x] UI fully switchable between Russian, Kazakh and English, with no untranslated strings
- [x] Search works across 2–3 entity types with accurate results
- [x] Admin panel: CRUD, role-based access, clean layout
- [x] Project starts locally with one command and has seeded demo data (fallback with cached images)
- [ ] Slides ready: topic, aim, 3–5 objectives, 2–3 competitors, SWOT, use-case diagram (3+ actors, 5+ use cases), ER diagram (5+ entities with PK and FK)

---

## 13. Open Questions (ask the user, then move to the Decision Log)

| ID | Question | Draft default / notes |
|---|---|---|
| OQ-4 | Underdog system: exact logic, thresholds, caps, anti-abuse | **Frozen** (Phase 2), re-check 2026-12-18. See section 6.5 |
| OQ-7 | XP sources and thresholds for piece levels | **Frozen** (Phase 2), re-check 2026-12-18 |
| OQ-8 | Streak and calendar details: what counts as activity, freeze/recovery | **Frozen** (Phase 2); fallback rule in 6.7 |

---

## 14. Decision Log

| Date | Decision |
|---|---|
| 2026-12-21 | The platform is named **64 Squares**. Placement: several goals, puzzles in any order (6.1). Log in and sign up are dialogs over the guest home page; the routes are unchanged |
| 2026-12-20 | The exam demo runs locally with Docker Compose. Public launch is deferred until the user explicitly reopens it. |
| 2026-12-20 | Standardize UI terminology in section 6.8. Translate generic Lichess labels while preserving authored titles and identifiers. |
| 2026-12-19 | Placement closes when the first rated attempt is created, even if the move request is interrupted. Warn before the move. Opening the board alone keeps placement available. Elo changes only at completion. |
| 2026-12-06 | Roles: Student, Teacher, Admin, plus Guest with limited access |
| 2026-12-06 | Private classes: join by code, link or QR, teacher accepts or rejects; public classes: leveled tutorial-style courses |
| 2026-12-06 | Free: public courses; paid: private classes with teachers; payment is a stub |
| 2026-12-06 | Teacher role is granted by an admin after a request |
| 2026-12-06 | UI languages: Russian, Kazakh, English; content comes later from a single resource |
| 2026-12-06 | Onboarding: questionnaire + test puzzle, starting points reduced by mistakes become the initial rating |
| 2026-12-06 | Class-to-class comparison uses the average rating per active member |
| 2026-12-06 | Character with uploaded avatar; piece badge next to the username; XP and rating are separate systems |
| 2026-12-06 | Streak (flame) and GitHub-style activity calendar are wanted |
| 2026-12-06 | This file is CLAUDE.md in English; open questions are tracked here so the agent closes them with the user |
| 2026-12-06 | Exam is in person with internet available; a one-command local start is still required as a fallback |
| 2026-12-06 | Platform form: web only, responsive (mobile-friendly) layout; no Telegram bot or Mini App |
| 2026-12-06 | OQ-10: exam on 2026-12-22; about 15 h/week per student; strict MVP with the stage plan in section 3 |
| 2026-12-06 | OQ-3: demo functionality list 1–7 (section 5); streak and calendar are reserve item 8 |
| 2026-12-06 | OQ-11: Django + DRF + python-chess, React (Vite) + react-chessboard + i18next, PostgreSQL, Docker Compose (section 9) |
| 2026-12-06 | OQ-1: FEN + UCI solution, server replies with opponent moves; teacher creates via FEN/moves form with preview; first wrong move fails, retries unrated, no hints (6.3) |
| 2026-12-06 | OQ-9: puzzles from the Lichess puzzle DB (CC0, ~200 seeded); 2–3 team-written English lessons (6.3) |
| 2026-12-06 | OQ-2: search over classes/courses, tasks, teachers; one field, three result tabs (section 7) |
| 2026-12-06 | OQ-5: one global Elo rating (K = 32) against the task rating; events tagged with optional class (6.4) |
| 2026-12-06 | OQ-12: onboarding = 3 test puzzles, start 1500, −200 per failed puzzle; levels <1200 / 1200–1399 / ≥1400 (6.1) |
| 2026-12-06 | OQ-6: active member = approved member with a rated attempt in the last 14 days (6.4) |
| 2026-12-06 | OQ-13: only admins create public classes; teachers create private classes (sections 4, 6.2) |
| 2026-12-06 | OQ-14: lecture = Lesson; Markdown content with ```fen blocks rendered as static boards; videos as links (6.2) |
| 2026-12-06 | OQ-4, OQ-7, OQ-8 frozen as Phase 2 until 2026-12-18; simple streak fallback rule recorded in 6.7 |
| 2026-12-06 | Auth: Django session authentication with CSRF, no JWT (section 9) |
| 2026-12-06 | The students make the presentation themselves; the agent works only on the implementation (section 3) |
| 2026-12-06 | Work split: the AI agent writes the code, the students review and refine it; the agent drafts kk/ru translations, the students review them (section 3) |
| 2026-12-07 | Puzzle content: 200 Lichess puzzles fetched from the official Lichess/chess-puzzles dataset (HuggingFace rows API, CC0), 25 per 200-point band from 600 to 2200, solutions of at most 3 student moves; stored in `apps/puzzles/fixtures/` |
| 2026-12-07 | Puzzle rules in code: any checkmating move counts as correct; reopening a puzzle resumes the open attempt (a reload cannot undo a mistake); themes are hidden until the attempt ends (they are hints); a teacher's attempts at their own puzzles are never rated |
| 2026-12-07 | Rating: `User.rating` holds the current value, every change goes through `apps.rating.services.apply_change` and writes a `RatingEvent`; built together with puzzles, ahead of the Dec 14–16 stage. The class tag on events comes with classes |
| 2026-12-07 | Classes in code: model `Classroom` (the "Class" entity); the owner is not a member row; join codes are 8 characters without 0/O/1/I and case-insensitive; a declined student may ask again; pending or declined students cannot see a private class (404, no leaks); public course lessons are open to every logged-in user, joining only adds the course to "My classes" |
| 2026-12-19 | Class catalog (6.2): the card of a private class is visible to everyone, joining needs Premium and the teacher's approval; withdraw, retry after 24 h, accept after a decline. Members without a known level have no place in leaderboards (6.4). Solutions after an attempt, "next" inside lessons and assignments, teachers manage their own puzzles (6.3); password change |
| 2026-12-19 | Review fixes: level unknown until the test or 10 rated puzzles; no rated puzzles during the test (6.1); attempts start with the first move; teacher puzzles unrated; titles and themes of unsolved puzzles hidden (6.3); no `@` in usernames; home page shows progress and assignments instead of the service status; ER diagram of the real tables in `docs/` |
| 2026-12-19 | Database (11): the volume is the single source of truth; seed_demo fills only an empty database (auto on first start), `--reset` is explicit; backup and restore scripts; unique titles and case-insensitive logins enforced by constraints; fixed Compose project name |
| 2026-12-15 | Paid-part stub (6.9): access_tier on the user; premium needed by students to ask to join private classes; one-button demo checkout, cancelling keeps joined classes; aigerim and dmitry seeded as premium |
| 2026-12-15 | Admin panel (8): users get full CRUD with self-protection and "owns classes" guards, rating not editable; classes and lessons reuse their own forms; puzzles lock position/solution after attempts and can be deleted only when unused |
| 2026-12-15 | Search (7): one endpoint returns all three types; classes visible only to their people (approved members), teachers = role teacher with their visible classes; prefix matches first; min 2 characters, 20 items per type |
| 2026-12-15 | Onboarding (6.1): skippable, can be taken later once and only before the first rated puzzle; questionnaire = experience + goal, used only for course recommendations; 3 random puzzles from 3 rating bands; existing and demo accounts are marked done |
| 2026-12-08 | Leaderboards (6.4): class tag set by where the puzzle was opened (lesson or assignment, members only); the class comparison lists every class including private ones (title, teacher, numbers only). `ACTIVE_MEMBER_DAYS = 14` in settings. Demo seed adds 4 students (sofia, nurlan, arman, lena), a second private class "Chess club: group B" and a rating history (nurlan is the inactive example) |
| 2026-12-08 | Assignments: private classes only; a puzzle solved at any time (even before the assignment) counts; work after the due date is accepted and marked late (6.2). `Attempt.assignment` is not needed and was dropped from the data model: results are computed from the student's attempts at the assignment's puzzles |
| 2026-12-08 | Demo seed: dmitry is also an approved member of the private class, so the results table has two students; the seed adds an open and an overdue assignment |
| 2026-12-07 | Lessons: no forced order (all lessons open), progress = lessons whose puzzles were all solved at least once; up to 20 puzzles per lesson; diagrams are drawn with White at the bottom. Not built yet: QR codes, materials (files), announcements, the class tag on rating events |
