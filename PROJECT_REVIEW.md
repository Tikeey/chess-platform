# Chess learning platform review · 19 December 2026

**Verdict.** The demo covers seven core workflows plus the separately graded search, language switcher and admin panel. Keep the feature freeze through the exam. The immediate operational risk is the assignment deadline. A rubric score also requires seeing the students' slides and presentation.

Review base `f543cc1`. Targeted code review of placement, puzzle play, rating, classes, assignments and localization. Claude reviewed the findings and supplied acceptance checks from the report alone. Codex reproduced both placement cases on a temporary PostgreSQL test database and implemented the changes. The team agreed to prioritize placement integrity and rehearsal. Archiving and storing a snapshot of difficulty bands were Claude's suggestions for future consideration.

## Evidence and changes

| Priority | Finding at review base | Outcome in this branch |
|---|---|---|
| High | Select three placement puzzles, delete one unused puzzle through the deletion service, solve both remaining puzzles. The test completed at 1500. Removing the last pending puzzle after the other two finish could leave no completion trigger. | Django PROTECT on OnboardingTask.task preserves the selected set. Admin usage counts include it. Deletion returns 409 puzzle_in_use. The API regression checks each deletion through the final puzzle and one rating event. |
| High | An unfinished rated attempt still allowed placement because can_start checked the rating ledger. An existing test explicitly allowed this despite §6.1. | User decision recorded on Dec 19. Creating a rated attempt closes placement under the user lock. A warning and test link precede the board. GET alone and teacher practice preserve eligibility. A repeated start resumes the same attempt with no Elo change. |
| Medium | The placement API returned the real puzzle title even when it described the tactic. The current page uses numbered labels. | Reuse the puzzle summary title rule. Check masked titles in the placement regression. |
| Medium | Leaderboard copy described successful solves in RU/KK and the English comparison. Activity uses completed rated attempts including failures. | Updated all three locales. Class averages still require an established level. |

The protection preserves existing links. It cannot reconstruct deleted links or correct historical scores. Before a demo with legacy data, check for incomplete placement sets and pending/skipped accounts with an already open rated attempt. Old accounts may still see a placement invitation until they resume. Investigate exceptions individually. Avoid a blanket reset. If bands become editable, preserve each test's original selection and difficulty, since applying today's configuration to yesterday's test could strand students.

## Follow-up with Claude Code

Claude Code read the repository in the existing local project session. It caught the session lookup fallback, silent language save failure, fixed browser title and startup ordering. Codex implemented the changes. The header now waits for a successful profile update before switching languages for a signed-in user. A failed initial session check offers reload on the same page. Compose waits for Django health.

The catalog now separates the best result and a resume link. A stale move carries the expected ply and receives a conflict. After an uncertain response the board waits for server state, including a matching finished attempt and current profile. Recovery never submits a move. A failed recovery leaves an explicit retry control.

**Rehearsal results.** A fresh internal Docker network without published ports started the cached images with npm offline. The seed produced 9 accounts and 200 puzzles. Student, teacher and admin profile updates and reads passed in RU, KK and EN. Search and classes returned successfully, the admin overview loaded, and both assignment deadlines appeared for the teacher and student. React header rendering covered all nine combinations separately. After container recreation the same attempt resumed at ply 2. These checks used isolated data. The real assignment dates may differ. Use separate demo accounts for the teacher applicant and the student who submits work.

To repeat after building the regular project images locally, use a recent Compose version supporting !override and !reset. The second command reaches Vite from inside the isolated network.

```sh
docker compose -p chess-rehearsal -f docker-compose.yml -f compose.rehearsal.yml up -d --no-build --pull never --wait
docker compose -p chess-rehearsal -f docker-compose.yml -f compose.rehearsal.yml exec frontend node -e "fetch('http://127.0.0.1:5173/api/health/').then(r=>{if(!r.ok)throw Error(r.status); console.log(r.status)})"
docker compose -p chess-rehearsal -f docker-compose.yml -f compose.rehearsal.yml down
```

## Browser rehearsal and exam plan

**Final run: 15/15 passed** in one invocation against a fresh database on Dec 19. Each cell represents a full suite. The network suite includes deliberate faults. Desktop viewport 1366 × 820, selected layout checks at 375 × 812.

| Edge walkthrough | RU | KK | EN |
|---|---|---|---|
| Student, placement, course, search, profile | Pass | Pass | Pass |
| Guest, filters, ten rated attempts, calibration | Pass | Pass | Pass |
| Teacher, private class, Premium, homework and results | Pass | Pass | Pass |
| Two tabs, stalled final move, offline recovery, profile failures | Pass | Pass | Pass |
| Admin CRUD, filters and teacher approval or rejection | Pass | Pass | Pass |

Claude Code wrote the admin walkthrough and reviewed the code and test coverage. Codex implemented the other suites, ran Microsoft Edge against an isolated Compose project and integrated the fixes. [Reproduction instructions and scenario list](scripts/e2e/README.md).

| Finding | Resolution |
|---|---|
| Skipping placement left the questionnaire on screen with a disabled submit button. | Return home after a successful skip. The profile still offers the test until the first rated attempt. |
| A delayed initial request overwrote an edited course name. | Cancel stale form requests in five editors. Ignore stale responses on course, lesson, invite and placement screens. |
| A rejected applicant disappeared when the teacher quickly switched tabs. | Refresh the currently selected membership list after the decision and ignore obsolete responses. |
| The first click after a retry or reconnection could be lost during the board reset. | Remount the board on retry and after authoritative recovery. |
| Two Kazakh buttons both said “Шығу”. | Use “Сыныптан шығу” for leaving a class. |

**December 22 demo.** The local database check found nine active demo accounts, four classes, 200 puzzles and zero placement sets missing a task. Both existing assignments expire before the exam. Create a new assignment live as the teacher with a future deadline and keep the previous one to show late results. Use separate accounts for a teacher applicant and an enrolled student. Use different browser profiles for each role, since tabs in one profile share a session.

Prepare images and dependencies on the presentation machine ahead of time. Use `docker compose up -d --no-build --pull never` for the regular stack with cached images. Check the projector and actual screen size before the exam.

## Engineering backlog

- **Assignment list.** MyAssignmentsView calls assignment_data for each row. A populated student list adds task and attempt queries per assignment. A manager also fetches students per row. Measure one vs twenty assignments with CaptureQueriesContext. Batch task IDs, memberships and attempts while keeping each deadline separate. Preserve first success and late flags.
- **Coupling.** Both puzzle and onboarding services import each other. Keep Elo isolated and keep a single rating writer. Move start, link and completion coordination into one application service with explicit transaction boundaries. Test two simultaneous starts before moving logic.
- **Delivery.** Add CI for Django tests, migration drift, npm test, translations and Vite. Consider lazy loading admin and board routes after measuring initial navigation. The bundle warning alone is insufficient evidence of slow interaction.
- **Team workflow.** CLAUDE.md is tracked while AGENTS.md was local at review time. Keep one versioned specification and a short pointer for the other agent once the team chooses the canonical file. The roadmap places character work before the exam in one section while the backlog defers its prerequisites. Keep XP, streak rules and underdog bonuses frozen pending separate decisions.

## Verification

Claude Code's second review identified stalled requests and a failed refresh after the final move. Puzzle requests now time out after ten seconds. A failed final refresh enters the same recovery path. A simulated timeout verified one POST followed by two reads.

Baseline 179 Django tests passed. Branch 183 passed, no migration drift, 6 frontend tests, 555 matching locale keys, Vite build passed with a large chunk warning. No load test, physical mobile device test, linguistic sign-off or assessment of slides. Apply onboarding migration 0002 through the normal Compose startup after merge.
