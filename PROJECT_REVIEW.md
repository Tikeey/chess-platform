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

## What to verify next

1. **Retry status, before the demo.** Fail once and leave the next attempt halfway through. The puzzle catalog shows the best finished result (failed), while the assignment table shows current work (in progress). See puzzles/services.py results_for, puzzles/views.py TaskListView and assignments/services.py results. Keep the distinction visible with a resume action and separate labels for best result and current attempt. Changing result precedence alone could also hide earned solution access. After success, both views should show solved with no second Elo event.
2. **Network interruption, before the demo.** PuzzlePage.jsx sends start and move separately. Start retries are covered. A lost response after a committed move can leave the board showing the old position because the catch block restores local state. Rehearse reload and resume. Follow up by fetching authoritative state after an uncertain response before accepting another move.
3. **Demo data and languages.** Check that an assignment is still open on the exam date and another is late. Exercise student registration, placement, class request, teacher approval, assignment, results, class comparison and admin CRUD on disposable data. Search for a known class, teacher and puzzle, plus an empty result. Switch RU, KK and EN on each role, reload and inspect validation errors and narrow layouts. Students should review terminology. Key parity only compares keys.
4. **Offline fallback.** On the exam machine, prepare images and dependencies in advance. Rehearse a start without network using cached images and a separate Compose project with free ports and an isolated volume. Verify the seeded accounts, board, and saved progress across restart. The running containers used in this review do not establish offline readiness.

## Engineering backlog

- **Assignment list.** MyAssignmentsView calls assignment_data for each row. A populated student list adds task and attempt queries per assignment. A manager also fetches students per row. Measure one vs twenty assignments with CaptureQueriesContext. Batch task IDs, memberships and attempts while keeping each deadline separate. Preserve first success and late flags.
- **Coupling.** Both puzzle and onboarding services import each other. Keep Elo isolated and keep a single rating writer. Move start, link and completion coordination into one application service with explicit transaction boundaries. Test two simultaneous starts before moving logic.
- **Delivery.** Add a CI gate for Django tests, migration drift, translations and Vite. Add a browser smoke test for the placement warning, role changes, and session language persistence. The frontend package currently has no test script. Consider lazy loading admin and board routes after measuring initial navigation. The bundle warning alone is insufficient evidence of slow interaction.
- **Team workflow.** CLAUDE.md is tracked while AGENTS.md was local at review time. Keep one versioned specification and a short pointer for the other agent once the team chooses the canonical file. The roadmap places character work before the exam in one section while the backlog defers its prerequisites. Keep XP, streak rules and underdog bonuses frozen pending separate decisions.

## Verification

Baseline 179 Django tests passed. Branch 182 passed, no migration drift, 549 matching locale keys, Vite build passed with a 729.19 kB JS chunk (214.36 kB gzip). No full browser walkthrough, offline rehearsal, load test or assessment of slides. No production data repair. Apply onboarding migration 0002 through the normal Compose startup after merge.
