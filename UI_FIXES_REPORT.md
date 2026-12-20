# Interface fixes, stage 2.1 (20 December 2026)

Executor: Claude Code. Reviewer: Codex.

Branch `feature/ui-stabilization`, cut from `feature/translation-review` (`34cf15b`, PR #15, still open and not merged). Nothing is committed or pushed; no PR was opened. Stage 2.2 was not started. No new dependencies, no backend, model or business logic changes. The team's database was not touched: all checks ran in separate Compose projects (`chess-uifix*`).

## Results

| Check | Result |
|---|---|
| Backend tests (isolated stack) | 183 passed. Backend code did not change after this run |
| `npm test` | 6 passed |
| `npm run check:i18n` | 555 keys in en, ru, kk |
| `npm run build` | passed (inside the frontend container; see the note below) |
| Browser scenarios, final code | 15 of 15 existing and 3 of 3 new passed |
| Audit crawl repeated, light theme | 1458 measurements: 0 page overflow, 0 contrast failures, 0 console errors |
| Audit crawl, dark theme | 1458 measurements (RU, KK, EN): 0 page overflow, 0 contrast failures, 0 console errors |
| HTTP 500, then repair and Retry | 28 pages (RU): an error with no false "empty" or "loading" text, and it goes away after Retry |

The build does not run on the Windows host here because the host `node_modules` has no `chess.js`. This predates the change.

Resolutions covered by the crawl: 1920×1080, 1366×768, 1024×768, 768×1024, 390×844, 360×800, with ordinary seed data plus long titles, a 46-character username and a long URL.

## UI-01: admin users table

- **Problem:** Delete buttons outside the visible area at 1366 and 1920.
- **Cause:** the admin panel shared the 1040 px reading width; six columns, with email and date and time each in their own.
- **Fix:** `.content:has(> .admin)` is 1440 px wide (other pages unchanged); email sits under the username; the registration column shows the date (full date and time in the tooltip). Other admin tables got wrapping for long names and owners.
- **Files:** `styles.css`, `pages/admin/AdminUsersPage.jsx`, `AdminClassesPage.jsx`, `AdminLessonsPage.jsx`, `AdminPuzzlesPage.jsx`, `pages/AdminTeacherRequestsPage.jsx`.
- **Verified:** no sideways scrolling in users, classes, lessons and puzzles at 1366 and 1920 (suite `ui`, three languages). Screenshots `UI-01-*`.
- **Remaining:** on phones the tables still scroll sideways (UI-09, not in this stage).

## UI-04: text widening the page (raised to P1)

- **Problem:** long usernames, titles, URLs and the editor hint widened pages; a long name collided with the header buttons.
- **Cause:** no wrapping rule for words longer than their box; the header name had no limit.
- **Fix:** `overflow-wrap: break-word` on `body` (wraps only, does not change minimum widths, so wide tables still scroll); the header name is cut with an ellipsis at 16 characters and has a `title`; the account block may wrap. No `overflow-x: hidden` was added.
- **Files:** `styles.css`, `components/Layout.jsx`.
- **Verified:** no overflow on home, profile, admin user form, class, lesson, editor and preview. The full name is on the profile page. Screenshots `UI-04-*`.
- **Remaining:** the name is shortened on wide screens too.

## UI-05 and UI-06: contrast and states

- **Problem:** Premium badge 1.73–1.89:1 in the light theme; tab counters and the active admin menu item invisible there.
- **Cause:** hard-coded gold and white-transparent colours.
- **Fix:** theme variables. The active admin item has a background, a green bar and bold text; the active top-menu item also got an underline. Hover states for buttons, tabs and search fields; `focus-visible` for selects. Inactive admin rows use muted text instead of 60 % opacity.
- **Files:** `styles.css`.
- **Verified:** premium badge and active menu at least 4.5:1 in both themes (suite `ui`), no other contrast failures in the crawls. Screenshots `UI-05-*`, `UI-06-*`.
- **Remaining:** hover states were not measured for contrast.

## UI-10: load errors

- **Problem:** "Nothing found" or an endless "Loading…" next to an error; no Retry.
- **Cause:** every page kept its own state; some turned a failure into an empty list, some shared one error between several requests, some never cleared it.
- **Fix:** one small hook, `hooks/useLoad.js` (data, error, reload; late answers ignored; no automatic retries), and `components/LoadError.jsx`. Retry is offered for network errors and 5xx, not for 4xx. Errors of a user action stay separate from load errors. Filters stay in the address. Deleting the last row of the last page now goes back to the first page instead of showing "not found".
- **Also fixed on the way:** the profile offered the teacher application form when loading the request failed; the puzzle picker kept an old error and could show results of an earlier query.
- **Files:** the two new files; `components/AdminParts.jsx`, `ClassLeaderboard.jsx`, `PuzzlePicker.jsx`; most files in `pages/` (see "Changed files").
- **Verified:** suite `ui` (admin lists keep filters, class page keeps the class when lessons fail, a late search answer does not replace a newer one) and the 28-page sweep. No new strings were needed.
- **Remaining:** the puzzle page keeps its own Retry, which reloads the page, also for a missing puzzle (UI-08).
- **Review hint:** this is the largest part of the diff. It touches more pages than the audit named, because the task asked for similar pages too.

## UI-11: search fields

- **Fix:** one `input[type="search"]` style (height 40 px, border, radius, background, placeholder colour, hover, focus ring) for the header, search page, admin lists and puzzle picker; the duplicated `.admin-search` rules are gone. Debounce and search logic are unchanged.
- **Files:** `styles.css`. Screenshot `UI-11-search-fields`.
- **Side effect:** the header field grew from 31 to 40 px, so the header on phones is 4 px taller (for example 243 → 247). The header is UI-02.

## UI-15: FEN sample in the lesson editor

- **Fix:** the sample is a three-line `<pre>` (soft wrapping only, one click selects it), without `⏎`.
- **Files:** `pages/LessonFormPage.jsx`, `styles.css`.
- **Verified:** the copied text renders a diagram in the preview and in the saved lesson. Screenshot `UI-15-lesson-editor-390`.

## UI-18: cut labels

- **Problem:** the admin search placeholder and Kazakh tab names were clipped.
- **Cause:** `* { min-width: 0 }` let tab buttons shrink below their label; placeholders were longer than the field.
- **Fix:** tabs keep their label width and wrap to a new row; the admin search field is wider; four placeholders are shorter with the same meaning.

| Key | Before | After |
|---|---|---|
| `admin.users.search` (ru) | Имя пользователя или электронная почта | Имя или email |
| `admin.users.search` (kk) | Пайдаланушы аты немесе электрондық пошта | Аты немесе email |
| `admin.puzzles.search` (ru) | Название, тема или ID задачи на Lichess | Название, тема или Lichess ID |
| `search.placeholder` (kk) | Сыныптар, есептер немесе мұғалімдер | Сынып, есеп немесе мұғалім |

- **Verified:** tabs, buttons and search placeholders fit at 360 px on the admin lists, puzzles, classes and search (suite `ui`). Screenshots `UI-18-*`.
- **Remaining:** **the students should confirm the two Kazakh strings.** Placeholders of ordinary (non-search) fields were not measured.

## Regression checks added

`scripts/e2e/ui.cjs` (suite `ui`), listed in `scripts/e2e/README.md`. Changes to `run.cjs`: the new suite is in the default list, runs after the others (it shares the admin account with `admin`, and both switch its language), and responses marked `x-e2e-injected` are not counted as server failures. No existing scenario was edited.

One existing scenario (`admin`, late teacher-request answer) failed during the work because the new hook aborted stale requests and the test waits for that response. The hook now lets the request finish and drops the answer, as the page did before.

## Changed files

- New: `frontend/src/hooks/useLoad.js`, `frontend/src/components/LoadError.jsx`, `scripts/e2e/ui.cjs`
- Components: `AdminParts`, `ClassLeaderboard`, `Layout`, `PuzzlePicker`
- Pages: `AdminTeacherRequests`, `AssignmentForm`, `Assignment`, `Assignments`, `ClassForm`, `Class`, `Classes`, `Home`, `Join`, `Leaderboard`, `LessonForm`, `Lesson`, `MyPuzzles`, `Onboarding`, `Premium`, `Profile`, `PuzzleCreate`, `Puzzles`, `Search`; admin `Classes`, `Lessons`, `Overview`, `Puzzles`, `UserForm`, `Users`
- Other: `frontend/src/styles.css`, `locales/ru.json`, `locales/kk.json`, `scripts/e2e/run.cjs`, `scripts/e2e/README.md`, `CLAUDE.md`

## Not checked

Physical phones and touch, Chrome, Firefox and Safari (only Edge), screen readers, 200 % zoom, the exam computer and projector. HTTP 500 sweep in KK and EN. Screenshots were reviewed by sampling.

## Own assessment

**8 / 10 for this stage.** All listed items are fixed and covered by checks. What holds it back: the load-state change is wide for one day before the exam (mitigated by the full scenario run), and the header and phone layout (UI-02, UI-03, UI-09) are still the weakest part of the interface.
