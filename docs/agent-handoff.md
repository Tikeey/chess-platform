# Parallel design work after Design 03

Read this first if you are joining the project. Read section 3 and the product rules in the root CLAUDE.md, plus AGENTS.md when available. Discuss work in Russian. Write code, comments and reports in English. The exam demo runs locally in English. Keep RU, KK and EN equally usable. No public deployment.

## Current handoff

**Design 01 through 03 are complete.** The baseline includes the club dashboard, guest and auth flows, placement, classes, lessons and assignments. Use the updated main containing this document. The previous main at 2346ebe lacks the design work. Reports under reports/ are local evidence and are optional for a fresh checkout.

**New agent = implementer B.** Your branch is `codex/design-06-admin`. Read the Design 06 checklist below, map the admin routes and shared components, capture a baseline and work only in your branch. Claude Code owns Design 04 in a separate checkout.

In your own clean clone, run `git fetch origin`, then `git switch --track origin/codex/design-06-admin` on first use or `git switch codex/design-06-admin` if it already exists locally. Verify `git status -sb` and `git log -1 --oneline`. At handoff the branch and origin/main point to the same commit. Never switch, pull, reset, stash or clean another person's worktree. Use separate clean worktrees or clones for concurrent edits.

## Assignments

| When | Claude Code (A) | New agent (B) | Codex and owner |
|---|---|---|---|
| First parallel round | Design 04, puzzle experience | Design 06, administration | Codex reviews each change independently. Owner decides integration |
| Second round | Design 05, profile, rankings and Premium | Design 07, search review and cross-screen checks | Codex consolidates findings and assigns fixes to the original author |
| Final rehearsal | Fix confirmed puzzle and account issues | Fix confirmed admin issues and verify search | Codex checks combined UI, translations and workflows. Owner accepts the demo build |

Stage numbers identify scope. Design 06 can run alongside 04. Start the next round when the corresponding first-round work has been reviewed. If time is short, prioritize a usable puzzle board, admin CRUD, search, language switching and one complete English rehearsal. Defer cosmetic additions.

### A — Design 04 and 05

- Own frontend/src/pages/PuzzlesPage.jsx, PuzzlePage.jsx, MyPuzzlesPage.jsx, PuzzleCreatePage.jsx and components/ChessBoard.jsx and Solution.jsx. Preserve board room at 1366×768, mobile controls, promotion, retries, solution availability, lesson and assignment context, rating feedback and next action. Check the placement warning before the first rated move, 409 recovery and interrupted requests. Verify that guest and lesson diagrams remain inert where intended. Test a puzzle opened from admin with B.
- Then own ProfilePage.jsx, LeaderboardPage.jsx, PremiumPage.jsx, PasswordCard.jsx and ClassLeaderboard.jsx. Verify the profile's stored error messages when switching languages, unknown levels, calibration, ranking ties as currently implemented and the Premium return route. Preserve demo-only checkout. Use existing data. Do not add new endpoints or charts that require a new feature.
- Own scenario edits in scripts/e2e/practice.cjs, network.cjs and student.cjs. Keep earlier assertions.

### B — Design 06 first assignment

- Own frontend/src/pages/admin/*, frontend/src/pages/AdminTeacherRequestsPage.jsx, frontend/src/components/AdminParts.jsx and scripts/e2e/admin.cjs. Reuse the current emerald, ivory and gold palette, local icons and typography. Keep the admin shell full width with a single sidebar.
- Inspect overview counts, users, classes, lessons, puzzles and teacher requests. Make search, filters, pagination, empty and error states easy to find. Preserve URL filters, labels, keyboard order, confirmation steps and accessible action names. Keep edit and delete reachable with long names. A wide table may scroll inside its own container. The page must not scroll sideways.
- Verify CRUD using disposable records, teacher approval and rejection, role restrictions and protection against self-demotion or self-deletion. Check shared editor entry and return. The owner retains class, lesson and assignment editors. A owns the puzzle editor. Report problems in those files to their owner instead of editing them.
- Next, own the search audit for SearchPage.jsx. Check classes, puzzles and teachers, counts, short queries, no results, long strings, query changes and visibility of private class previews. Document reproducible defects before changing search. Verify the integrated desktop and mobile navigation, including the guest header at 1024 px. Send shared-shell fixes to Codex for assignment.

## Prevent conflicts

- Keep styles in separate scoped files imported from the owning feature, for example puzzles.css and admin.css. Avoid broad element selectors. Use the existing styles.css variables. Do not change shared tokens or global layout from a feature branch.
- Codex coordinates changes to styles.css, Layout.jsx, useShell.js, App.jsx, Icon.jsx, shared form controls, PuzzlePicker.jsx, shared cards, scripts/e2e/run.cjs, layout.cjs, common docs and Compose configuration. For a shared change, send the file, exact change and reason to Codex through the owner. Assign one writer before editing. Continue unrelated work in parallel.
- For translations, reuse current keys. A owns puzzle, profile, rankings and Premium wording. B owns admin and search wording. Add each key to all three locale files in the same change. Touch only your feature's keys and avoid reformatting the dictionaries. Coordinate common keys, then run check:i18n on the combined tree. Keep authored lessons and puzzle titles in English.
- Keep separate stage reports. Codex maintains the shared status after review. Preserve existing untracked assets and tests. No dependency, backend, schema, scoring or permission changes in this design pass. No commits, pushes, PRs or merges on the owner's behalf unless requested.

## Tests and delivery

1. Follow scripts/e2e/README.md. Use distinct Compose projects such as chess-d04-a and chess-d06-b, isolated volumes and disposable accounts. The runner and browser overlay both use 127.0.0.1:15173. On one machine, reserve one browser session at a time, stop only your own rehearsal stack, then release the port. Different project names alone do not prevent port conflicts. Never reset the owner's database or use down -v.
2. Check RU, KK and EN in light and dark themes. Include 320, 390, 1024, 1366×768 and 1920 px, long text and keyboard navigation. Capture matching before and after views. Record actual zoom and physical-device coverage separately.
3. Run git diff --check, npm test, npm run check:i18n and npm run build in the appropriate directories. A runs node scripts/e2e/run.cjs ru,kk,en practice network student. B runs node scripts/e2e/run.cjs ru,kk,en admin ui. Run on the isolated stack. Codex checks all eight suites in three languages after integration, Django tests and cold startup. Use a fresh assignment for the presentation.
4. Deliver reports/UI_DESIGN_NN.md and reports/ui-design-NN/{before,after}/, replacing NN with 04, 05 or 06. B uses reports/UI_DESIGN_07_SEARCH.md and reports/ui-design-07-search/ for the search audit. Reports are local. If working on separate machines, share them explicitly with the owner. Include base revision, changed and new files, commands, results, failures, screenshots and outstanding shared edits. Finish with a short Russian handoff. The owner relays it to Codex.

## Possible later work, pending approval

| Candidate | Proposed lead | Dependency |
|---|---|---|
| Rating history, review of mistakes, daily puzzle | A | Confirm data availability and scope first |
| Notifications, class announcements, teacher progress summaries | B | Confirm recipients, visibility and backend requirements |
| Streaks, XP, character badges and underdog rules | Codex coordinates design with the owner | Resolve OQ-4, OQ-7 and OQ-8 as applicable before implementation |
| Hosting and public accounts | Owner | Deferred until explicitly reopened |

These are planning options only. Keep the exam build focused on existing functionality.
