# Chess learning platform review · 19 December 2026

**Verdict.** The MVP has enough implemented functionality for the exam. Freeze feature work until a clean rehearsal. The main risk is that individually correct screens disagree about the same student's progress. A rubric score would require seeing the presentation and the live workflows.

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

## Browser checks still to rehearse

1. **Retry status, before the demo.** Fail once and leave the next attempt halfway through. The puzzle catalog shows the best finished result (failed), while the assignment table shows current work (in progress). See puzzles/services.py results_for, puzzles/views.py TaskListView and assignments/services.py results. Keep the distinction visible with a resume action and separate labels for best result and current attempt. Changing result precedence alone could also hide earned solution access. After success, both views should show solved with no second Elo event.
2. **Network interruption.** Interrupt the connection during a move. Verify the recovery button, resume the board, and compare the profile rating with the result. Test the same puzzle in two tabs.
3. **Demo data and languages.** Check that an assignment is still open on the exam date and another is late. Exercise student registration, placement, class request, teacher approval, assignment, results, class comparison and admin CRUD on disposable data. Search for a known class, teacher and puzzle, plus an empty result. Switch RU, KK and EN on each role, reload and inspect validation errors and narrow layouts. Students should review terminology. Key parity only compares keys.
4. **Offline fallback.** Prepare images and dependencies on the presentation machine ahead of time. Use `docker compose up -d --no-build --pull never` for the regular stack with cached images. Check the actual browser, board and current deadlines on that machine.

## Engineering backlog

- **Assignment list.** MyAssignmentsView calls assignment_data for each row. A populated student list adds task and attempt queries per assignment. A manager also fetches students per row. Measure one vs twenty assignments with CaptureQueriesContext. Batch task IDs, memberships and attempts while keeping each deadline separate. Preserve first success and late flags.
- **Coupling.** Both puzzle and onboarding services import each other. Keep Elo isolated and keep a single rating writer. Move start, link and completion coordination into one application service with explicit transaction boundaries. Test two simultaneous starts before moving logic.
- **Delivery.** Add CI for Django tests, migration drift, npm test, translations and Vite. Consider lazy loading admin and board routes after measuring initial navigation. The bundle warning alone is insufficient evidence of slow interaction.
- **Team workflow.** CLAUDE.md is tracked while AGENTS.md was local at review time. Keep one versioned specification and a short pointer for the other agent once the team chooses the canonical file. The roadmap places character work before the exam in one section while the backlog defers its prerequisites. Keep XP, streak rules and underdog bonuses frozen pending separate decisions.

## Verification

Claude Code's second review identified stalled requests and a failed refresh after the final move. Puzzle requests now time out after ten seconds. A failed final refresh enters the same recovery path. A simulated timeout verified one POST followed by two reads.

Baseline 179 Django tests passed. Branch 183 passed, no migration drift, 6 frontend tests, 555 matching locale keys, Vite build passed with a large chunk warning. No full browser walkthrough, load test or assessment of slides. No production data repair. Apply onboarding migration 0002 through the normal Compose startup after merge.
