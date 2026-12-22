# 64 Squares · exam guide · v1.1.0

**Basics of Information Systems** · English · in-person team presentation and working local application. The 180-minute exam window is separate from the suggested walkthrough below. Verify the allocated speaking time with the examiner.

## Evidence against the rubric

| Criterion | Maximum | Evidence to present |
|---|---:|---|
| Presentation | 15 | Topic, aim, 3–5 objectives, 2–3 competitors, SWOT, use-case and ER diagrams. Students supply the final slides. |
| More than five functions | 10 | Eight workflows below, counted separately from language, search and administration. |
| At least two languages | 5 | Switch EN → KK → RU → EN, refresh and show the persisted choice. There are 630 keys per language. |
| Accurate search over two or three types | 5 | Three result tabs with counts, links, empty states and private previews. |
| Administration | 5 | Custom React panel, role checks and CRUD for users, classes, lessons and puzzles. |

These are maximum points, not a prediction of the grade.

**Topic and aim.** A chess learning information system connects independent practice with teacher-led instruction. Its aim is to turn each verified solution into progress that a student and teacher can inspect.

**Four objectives.** Assess a starting level, organize courses and private instruction, validate chess moves on the server, and make results traceable through assignments and rating history.

**Presentation preparation.** Compare Chess.com and Lichess using a common task such as assigning practice and inspecting results. Verify current competitor features before presenting. Suggested SWOT discussion covers integrated grading as a strength, English-only authored lessons as a weakness, school clubs as an opportunity and adoption of established alternatives as a threat. Draw three actors and at least five use cases using the actions below. Show the [15-entity ER diagram](er-diagram.md) with PK and FK labels.

## Eight workflows and actors

1. A visitor registers as a student. Students sign in by username or email, manage preferences and request teacher access. An administrator reviews the request.
2. The student chooses experience and one or more goals. Three random placement puzzles can be solved in any order. Each failed puzzle costs 200 from 1500. A skipped test remains available until creation of the first rated attempt. The alternative calibration path uses ten rated puzzles. Level thresholds are 1200 and 1400.
3. A teacher opens a private class. Students apply through a code, invitation link or catalog. A student needs demo Premium for a new request. The owner decides admission. Public previews omit member-only resources.
4. A student joins a public course, opens Markdown lessons with static FEN diagrams and tracks progress. Solving all linked puzzles completes a lesson. A lesson without puzzles uses a read marker.
5. A student plays on the interactive board. The API validates the move, returns an opponent reply when appropriate and retains unfinished attempts. A wrong move ends an attempt. A retry cannot award another rating change.
6. A teacher assigns up to 20 puzzles to a private class with a deadline. Earlier successes count. Late first successes are marked. The results table joins approved students to puzzle attempts.
7. The student checks a global rating, class standings and comparisons across classes. Members without an established level have no rank. Class averages include approved members with a known level and a rated puzzle event in the last 14 days.

8. Students open the bell to find new assignments and decisions. Class owners receive join requests. Admins receive teacher applications. Opening an item marks it read and navigates to the relevant screen. The panel updates on open and every two seconds while the tab is visible.

## Synchronization in v1.1.0

One database serves all three devices. Open views poll every two seconds. Returning to a hidden tab or restoring connectivity triggers a read. Network and server latency can extend the wait. Polling never replays a move or submits a form. Results include ordered task IDs so that the UI can avoid showing cells under outdated puzzle headings. The hotspot scenario passed in Edge in EN, KK and RU with separate accounts and a phone-sized viewport. This checks application behavior. Rehearse physical connectivity on the actual hotspot separately.

## Implementation and measurable boundaries

- Three Docker Compose services. React 19 and Vite serve the browser at port 5173. Vite proxies /api to Django 5.2 and DRF 3.16 on port 8000. PostgreSQL 17 persists the data. Nine Django application modules expose 54 URL patterns under /api across eight URL modules. Rating is a shared service. A pattern can support several HTTP verbs.
- Django sessions, CSRF tokens for unsafe requests and role checks at the API. Student, teacher and admin are stored roles. Guest is anonymous. The custom /admin is separate from the internal Django admin.
- The local seed has one administrator, one teacher and seven students. Existing volumes can differ. The bundled 200 Lichess puzzles are CC0. No live chess service is required.
- Global search normalizes whitespace and accepts 2–100 characters. A 300 ms delay limits requests. The API returns totals and up to 20 results per type. Class title/description, puzzle title/theme/ID and active teacher username have separate providers. A generated dictionary maps 49 theme keys to localized labels. Authored text remains in its original language.
- The browser uses react-chessboard and chess.js. The server uses Python chess to validate FEN positions and UCI moves. It accepts an alternative checkmate. A stale expected ply can return HTTP 409. The client reloads server state after an interrupted request.
- For a first eligible Lichess attempt, E = 1 / (1 + 10^((difficulty − rating) / 400)). The change is round(32 × (score − E)), with score 1 or 0. Placement, retries and teacher puzzles do not use this Elo change. The rating service writes the current value and a ledger event. The class tag records the learning context when membership and puzzle association are valid.
- Local baseline verification covered 198 Django tests, six frontend tests, translation parity, the generated vocabulary and a production build. Edge rehearsal of the application at 704418c covered ten suites in three languages. Two registration timeouts passed on separate retries. Offline startup was checked on an isolated Docker network with cached images. Physical mobile devices and the projector were not tested.

## Data model

The public schema has 24 tables. Nine support Django infrastructure. The 15 domain tables have 15 primary keys and 29 foreign keys. The ID is the primary key in every row below. Each reference corresponds to one FK.

| Table | References | Responsibility |
|---|---|---|
| core_notification | recipient, membership, assignment, teacher request | Read status and source links. The last three references are optional. |
| accounts_user | — | Identity, language, plan, rating and placement state |
| accounts_teacherrequest | user, reviewer | Role application and decision |
| classes_classroom | owner | Course or private class |
| classes_membership | classroom, user | Unique user/class pair and admission state |
| classes_lesson | classroom | Ordered content |
| classes_lessonread | lesson, user | Completion without puzzles |
| classes_lessontask | lesson, task | Ordered lesson puzzles |
| puzzles_task | creator | Position, moves, difficulty and source |
| puzzles_attempt | user, task, classroom | Play state and result |
| assignments_assignment | classroom, creator | Instructions and deadline |
| assignments_assignmenttask | assignment, task | Ordered assignment puzzles |
| onboarding_onboardingtest | user | At most one placement test per user |
| onboarding_onboardingtask | test, task, attempt | Selected task and optional first attempt |
| rating_ratingevent | user, attempt, classroom | Change, reason and resulting rating |

One owner can have many classes. Membership implements a many-to-many relationship. LessonTask and AssignmentTask allow the same puzzle to be reused. RatingEvent and OnboardingTask each have an optional unique attempt reference. Results are computed from attempts, so the system needs no separate assignment-grade table.

## Suggested live walkthrough (12 minutes)

| Time | Operator and action | Visible evidence |
|---|---|---|
| 0–2 | Student registers a disposable account, selects goals and opens placement. Switch to a prepared student profile for practice. | Entry, placement, recommended courses |
| 2–3 | Student opens Tactics for beginners and a lesson. Switch languages and refresh. | Diagram, progress and translated controls |
| 3–4 | Search for club, teacher, Fork, Вилка and Шанышқы. Select the puzzle tab explicitly. | Two class cards, one seeded teacher, 34 puzzles for each equivalent theme on the original fixture |
| 4–6 | Teacher shows requests and creates a group A assignment with one unused puzzle, e.g. 006pe, due next week. | Admission controls, ordered puzzle list and deadline |
| 6–8 | Approved student aigerim opens the new assignment from the bell and solves it. Teacher watches results update automatically. | Completion, Elo change, class rankings and class comparison |
| 8–10 | Admin creates a disposable student, finds it, edits its language and deletes only that account. Show teacher requests and protected actions. | All four CRUD operations and role separation |
| 10–12 | Run the SQL script below and compare with the UI. | Table and FK counts, memberships, assignment, attempt and rating ledger |

Follow the [hotspot instructions](../README.md#three-devices-on-a-phone-hotspot). Use the host PC for the teacher, the second PC for the admin and the phone for the student. Keep the results tab visible. If the hotspot isolates clients, use three separate browser profiles on the host. Reserve the rated attempt for the actual presentation. Check for previous attempts before relying on an Elo change. The query for 006pe returns no row until that puzzle is assigned. A missing attempt then produces nulls. Never display raw account, session or solution data.

```sh
docker compose exec -T db psql -X -U chess -d chess -v ON_ERROR_STOP=1 -f /scripts/exam.sql
```

This uses the default local database name and user. The script runs in a read-only transaction. For the full HTTP contract see [section 11](../CLAUDE.md).

## Repeatable checks

```sh
docker compose exec -T backend python manage.py test
docker compose exec -T backend python manage.py makemigrations --check --dry-run
docker compose exec -T frontend npm test
docker compose exec -T frontend npm run check:i18n
docker compose exec -T frontend npm run build
python scripts/search_labels.py --check
```

The final command uses host Python. Follow [browser instructions](../scripts/e2e/README.md) on an isolated database. Run the eight default suites and then session and search separately. Use sequential runs on a busy machine.
