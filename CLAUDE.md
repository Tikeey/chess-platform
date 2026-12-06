# CLAUDE.md — Chess Learning Platform (working title)

This file is the single source of truth for the AI agent working on this project. Read it fully at the start of every session. Keep it up to date: when a decision is made, move it from **Open Questions** to the **Decision Log** (see the end of this file).

---

## 1. How to work with the user (read first)

- The team is **two students plus you (the AI agent)**. The user will discuss project details with you directly, and one of your jobs is to **find and close the gaps** in this specification.
- Section 13 (**Open Questions**) lists everything that is undecided. Before implementing anything that touches an open question, **stop and ask the user**. Offer 2–3 options with a recommendation, then record the answer in the Decision Log. Never silently invent behavior for an open question.
- At the start of a session, check which open questions block the current task and ask about them first. Keep questions short and grouped.
- If you notice a contradiction, a missing edge case, or a scope risk anywhere in this file, say so. Do not just comply.
- Language: **chat with the user in Russian** unless they switch. **Code, comments, commit messages, docs and this file are in English.**
- Do not choose or change the **tech stack** on your own (see section 8). Do not scaffold the project until the stack is confirmed.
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

- Format: offline project presentation, **180 minutes**, **language of the exam: English**.
- The team presents slides **and** demonstrates the working project.
- Team: 2 students + AI agent.
- Exam date: **TBD** (see Open Questions).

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
| Teacher | Role granted by an admin after a request | Everything a student can do, plus: create classes (private or public if allowed), approve or reject join requests, publish materials, lectures and assignments, create puzzles, see class results |
| Admin | Platform administrator | Full CRUD on users, classes, lessons, tasks; review teacher requests; manage roles; moderate content |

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

> The exam needs **more than 5 demoable functionalities**. The final list is still an open question (OQ-3). The MVP and Phase 2 items above are the candidates.

---

## 6. Domain rules

### 6.1 Onboarding and initial rating
1. At registration the user fills a **short questionnaire**, then solves a **test puzzle** (or a few).
2. Every new user starts with a **fixed number of rating points** (value TBD, keep it a config constant).
3. Each **mistake** in the test tasks **subtracts points**. The points that remain become the user's **initial rating**.
4. The result also sets the user's starting **level** (beginner / intermediate / advanced), which decides which tasks and public courses are recommended.

### 6.2 Classes
**Private class**
- Created by a teacher. Students join by **code, link or QR code**.
- A join creates a **pending request**. The teacher (class creator) can **accept or reject** it.
- Teams-like features: announcements/feed, materials (files, links), **lectures**, assignments with due dates, results per student.

**Public class**
- Open to anyone, no approval needed.
- Split into **levels**; works as a **tutorial-style course** (lessons in order, puzzles after each lesson, progress tracking).
- Does not focus on individual students.

### 6.3 Tasks (puzzles)
- Interactive board: the student makes moves, the system checks them against the stored solution.
- Validation of chess rules and the solution check must be **authoritative on the server** (the client only helps the UX). Do not send full solutions to the client before the task is solved.
- Task format, creation flow for teachers, hints and attempt limits: **open** (OQ-1).
- Tasks have a **difficulty grade**. Which tasks a user sees depends on the **user's level or the class level**.

### 6.4 Rating
- The rating changes through solving tasks (points gained, points lost on mistakes).
- **Class leaderboard:** ranks members of one class.
- **Between classes:** compare classes by the **average rating per active member** (not the sum, so large classes do not always win). The definition of "active" is TBD (OQ-6).
- Keep the rating logic in one isolated module with **unit tests**. Store changes as an append-only ledger of rating events so the rating can be audited and recomputed.
- Whether the rating is global per user or per class membership is **open** (OQ-5). Draft default: one global rating, with each rating event tagged with an optional class so class leaderboards can be computed.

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

### 6.8 Languages
- The **interface** is available in **Russian, Kazakh and English**. No hardcoded UI strings: use translation keys and per-language files. A language switcher must be visible, and the choice is saved in the user profile.
- **Lessons and tasks content** will be loaded later from a single external resource, in one language. Content translation is not needed now.

### 6.9 Paid part (STUB)
- Private classes with teachers are the paid product, but there is **no real payment**.
- Implement only a simple flag (for example `access_tier: free | premium`) and a mock "upgrade" flow, so the business model can be shown in the demo.
- Do not integrate any payment provider.

---

## 7. Search (TBD, OQ-2)

The exam requires accurate search over **2–3 entity types** with a clean UI. Candidates: classes/courses, tasks, users (teachers). The final choice is open. Design the backend so that adding an entity type is easy.

---

## 8. Admin panel

Requirements from the exam: **CRUD operations, role-based access, functional and organized layout.**

- CRUD for users, classes, lessons/materials, tasks.
- Review and approve or reject **teacher requests**.
- Change user roles.
- Only users with the admin role can access it (enforced on the backend).

---

## 9. Tech stack

**Not chosen yet. The user will decide.** Do not pick a stack on your own and do not scaffold until it is confirmed.

When the stack is chosen, record it in the Decision Log and fill in section 11. The stack must support: a chess board with move validation, i18n for 3 languages, file upload (avatars, materials), role-based access, search, and a one-command local start for the demo.

---

## 10. Data model (DRAFT for the ER diagram)

The exam needs **5+ entities with PK and FK**. This draft is a starting point, so refine it with the user.

| Entity | Key fields | Relations (FK) |
|---|---|---|
| User | id (PK), username, email, password_hash, role, language, timezone, avatar, created_at | — |
| CharacterProfile | id (PK), xp, piece_level, streak_current, streak_best | user_id → User (unique) |
| TeacherRequest | id (PK), status, created_at | user_id → User, reviewed_by → User |
| Class | id (PK), title, description, type (public/private), join_code, level, access_tier | owner_id → User |
| ClassMembership | id (PK), status (pending/approved/rejected), joined_at | class_id → Class, user_id → User |
| Lesson | id (PK), title, content, level_no, position | class_id → Class |
| Material | id (PK), type (file/link), title, url_or_file | class_id → Class, lesson_id → Lesson (nullable), created_by → User |
| Task | id (PK), title, difficulty, position_fen, solution_moves | created_by → User |
| Assignment | id (PK), title, due_at | class_id → Class, created_by → User |
| AssignmentTask | id (PK) | assignment_id → Assignment, task_id → Task |
| Attempt | id (PK), is_correct, mistakes_count, points_delta, created_at | user_id → User, task_id → Task, assignment_id → Assignment (nullable) |
| RatingEvent | id (PK), delta, reason, created_at | user_id → User, class_id → Class (nullable), attempt_id → Attempt (nullable) |
| ActivityDay | id (PK), date, solved_count | user_id → User (unique with date) |
| Notification | id (PK), type, payload, is_read, created_at | user_id → User |

---

## 11. Repository structure and commands

**TBD after the stack is chosen.** Once known, document here: folder layout, how to install, run, test, lint and build, and how to seed demo data.

Planned (stack-independent):
- `docs/` for presentation artifacts: use-case diagram, ER diagram, SWOT, competitive analysis, as text sources (for example Mermaid or PlantUML).
- A **seed script** creating demo data: one user per role, sample public and private classes, sample puzzles, some rating and streak history.

---

## 12. Conventions and quality rules

- Never hardcode UI strings; always use translation keys.
- All business rules (rating, underdog, streak, XP) live on the **backend** and are covered by **unit tests**. Tunable numbers are config constants, not magic numbers.
- Validate all input on the server. Validate uploads (type and size).
- Enforce permissions on the backend for every endpoint.
- Keep commits small and messages clear (English). Two developers work in parallel, so use feature branches and avoid editing the same files without telling the user.
- Do not add heavy dependencies without asking.
- Keep this file and the `docs/` diagrams in sync with the code.

### Definition of done for the exam demo
- [ ] More than 5 functionalities work end to end in the demo
- [ ] UI fully switchable between Russian, Kazakh and English, with no untranslated strings
- [ ] Search works across 2–3 entity types with accurate results
- [ ] Admin panel: CRUD, role-based access, clean layout
- [ ] Project starts locally with one command and has seeded demo data (the exam is offline)
- [ ] Slides ready: topic, aim, 3–5 objectives, 2–3 competitors, SWOT, use-case diagram (3+ actors, 5+ use cases), ER diagram (5+ entities with PK and FK)

---

## 13. Open Questions (ask the user, then move to the Decision Log)

| ID | Question | Draft default / notes |
|---|---|---|
| OQ-1 | Puzzle format, teacher creation flow, hints, attempt limits | Position as FEN + solution moves; teacher sets up a position on the board and records moves |
| OQ-2 | Which 2–3 entity types does search cover? | Classes/courses, tasks, users (teachers) |
| OQ-3 | Final list of 6+ functionalities for the demo | See section 5 |
| OQ-4 | Underdog system: exact logic, thresholds, caps, anti-abuse | See section 6.5 |
| OQ-5 | Rating: global per user or per class membership? | Global rating, events tagged with optional class |
| OQ-6 | Definition of an "active member" for class averages | e.g. at least one attempt in the last N days |
| OQ-7 | XP sources and thresholds for piece levels | Config constants |
| OQ-8 | Streak and calendar details: what counts as activity, freeze/recovery | Solving at least one puzzle per day |
| OQ-9 | Source of lesson and task content (the "single resource") | Language and format to be decided |
| OQ-10 | Exam date and development timeline | Needed to split work into stages |
| OQ-11 | Tech stack | The user will decide |
| OQ-12 | Starting rating value and penalty per mistake in onboarding | Config constants |
| OQ-13 | Who can create public classes: admins only, or approved teachers too? | Admins and approved teachers |
| OQ-14 | Lectures: structure and content format (rich text, embedded boards, video links?) | To discuss |

---

## 14. Decision Log

| Date | Decision |
|---|---|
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
