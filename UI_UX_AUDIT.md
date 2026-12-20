# UI/UX audit, 20 December 2026

Auditor: Claude Code. Reviewer: Codex. No application source code, business logic or user data was changed.

## Scope and method

- Code under test: `feature/translation-review` at `34cf15b` (PR #15, open, not merged).
- Environment: a separate Compose project `chess-uiaudit` (`compose.rehearsal.yml` + `scripts/e2e/browser.yml`), fresh seed, Microsoft Edge driven by Playwright. The user's database was not touched.
- Extra audit data in the isolated database only: a class, lesson and assignment with very long titles, a 46-character username, a new student, a pending join request.
- Coverage: guest, free student, premium student, new student, teacher and admin pages. RU, KK and EN, light theme, at 1920×1080, 1366×768, 1024×768, 768×1024, 390×844 and 360×800 (1458 measurements: overflow, clipping, contrast, touch targets, unlabeled fields, console errors). Dark theme: RU at 1366 and 390.
- Separate scripted checks: keyboard, a solved and a failed puzzle, promotion, HTTP 500 on seven pages, slow loading, missing records, language persistence, admin tables without the long test data.
- Screenshots were reviewed by sampling, not one by one.

**Passed:** no console errors, no unlabeled form fields, no failed page loads, no contrast failures in the dark theme. The language choice survives a reload. Server validation messages are translated. Delete and leave actions ask for confirmation. The board is large and fits 1366×768 for an ordinary student.

Effort is the estimated agent time including a check: **S** 5–10 min, **M** 15–30 min, **L** over an hour.

## Confirmed defects

No P0 (demo blocker) was found in the interface.

### P1

| ID | Page / component, code | Problem and reproduction | Proposed fix | Effort | Regression risk |
|---|---|---|---|---|---|
| UI-01 | Admin → Users. `frontend/src/pages/admin/AdminUsersPage.jsx:38-80`, `styles.css:136-140` | With ordinary seed data, part of the Actions column (the Delete buttons) is outside the visible area: 84 px hidden at 1366, 129 px at 1920. Open `/admin/users` as admin. The admin panel is graded. ([screenshot](ui-audit/UI-01-admin-users-1366.png)) | Widen the content area for `.admin`, stack email under username, drop the time from the registration date | S | Low. `admin.cjs` selects rows and buttons |
| UI-02 | Header. `components/Layout.jsx:34-100`, `styles.css:42-134, 808-822` | For a logged-in user the header takes two rows at 1366 and 1024 (114 px) and 243–288 px on phones, about a third of an 844 px screen. Every page. ([phone](ui-audit/UI-02-header-phone.png), [1366](ui-audit/UI-02-header-1366.png)) | Tighten spacing and hide the role badge in the header on desktop; collapse the navigation behind a menu button below 600 px | M | Medium. e2e uses `.account-name`, `.lang-switch` and nav links |
| UI-03 | Puzzle. `pages/PuzzlePage.jsx:206-240`, `styles.css:479-500, 802` | On 390×844 the result of a move starts at y=810: "Wrong move" is barely visible, rating change and "Next puzzle" are not. For a new student at 1366×768 the placement warning pushes the board bottom to 787 px. ([phone](ui-audit/UI-03-feedback-below-fold-390.png), [desktop](ui-audit/UI-03-board-cut-1366.png)) | Do UI-02 first; limit board width by viewport height; move the warning to the side column; on phones place the status next to the board | M | Medium. Board tests click squares |

### P2

| ID | Page / component, code | Problem and reproduction | Proposed fix | Effort | Regression risk |
|---|---|---|---|---|---|
| UI-04 | Lesson, lesson editor, header, class page. `styles.css:34, 146, 686`, `pages/LessonFormPage.jsx:142` | Unbroken text widens the whole page on phones: the editor's FEN hint (19–84 px, **with any data**), a long URL in a lesson (242–272 px), a long username (292–322 px), a long word in a class description (40–70 px). A long username also adds 18 px at 1366 on the admin user page. ([lesson](ui-audit/UI-04-lesson-overflow-390.png), [name](ui-audit/UI-04-long-username-390.png), [hint](ui-audit/UI-04-editor-hint-390.png)) | `overflow-wrap: anywhere` for headings, `.lead`, `.markdown`, `.hint code`, `.account-name` | S | Low |
| UI-05 | Premium badge. `styles.css:1195-1198` | Contrast 1.73–1.89:1 in the light theme; hardly readable, likely worse on a projector. Private class cards and the header of a premium user. ([screenshot](ui-audit/UI-05-premium-badge.png)) | Use `var(--warn)` | S | None |
| UI-06 | Tab counters, admin side menu. `styles.css:1016-1022, 1091-1096` | White transparent backgrounds are invisible in the light theme: no counter pill, no hover, the active admin section is only bold. | Use `var(--line)` / `var(--surface)` | S | None |
| UI-07 | Class page. `pages/ClassPage.jsx:242` | The tab is not in the URL: Assignments → open one → browser Back returns to Lessons. Repeats in the teacher demo. | Keep the tab in `?tab=`, as the class catalog does | S | Low |
| UI-08 | Missing records. `PuzzlePage.jsx:185`, `LessonPage.jsx:46`, `AssignmentPage.jsx:94`, `ClassPage.jsx:300` | `/classes/9999` and similar show only "Not found" with no link in the page body (the header still works). A missing puzzle offers Retry, which cannot help. | Shared not-found block with a link back | S | Low |
| UI-09 | Wide tables on phones: class requests, class leaderboard, ranking. `styles.css:362` | They scroll sideways with nothing showing it; Accept and Decline are off screen at 390. ([screenshot](ui-audit/UI-09-requests-table-390.png)) | Put actions under the name on narrow screens, or add a scroll shadow | M | Low |
| UI-10 | Errors. `components/AdminParts.jsx:55`, `ClassPage.jsx:400` | After HTTP 500 the admin list shows the error **and** "Nothing found"; a class shows the error and an endless "Loading…". Most pages offer no Retry. | Do not render empty or loading states when there is an error | S | Low |
| UI-11 | Search fields. `styles.css:1002-1015` | Header and search page inputs keep browser default borders, unlike all other fields; the header one is 31 px high. ([screenshot](ui-audit/UI-11-search-input.png)) | Reuse the `.field input` style | S | None |
| UI-12 | Promotion picker. `components/ChessBoard.jsx:80-105` | Focus stays on `body` and Escape does not close it. Mouse and touch work. ([screenshot](ui-audit/UI-12-promotion-360.png)) | Focus the first button, close on Escape | S | Low |
| UI-13 | Board keyboard access. `components/ChessBoard.jsx` | Pieces take focus (role "button", "draggable", no label), but Space, arrows, Space, Enter sent no move. I found no keyboard way to solve a puzzle. | A move input or keyboard square selection. After the exam | L | Medium |
| UI-14 | `frontend/index.html` | No favicon; the browser tab shows a generic icon. | Add an SVG of the brand mark | S | None |
| UI-15 | Lesson editor hint. `pages/LessonFormPage.jsx:142` | The FEN example is one line with `⏎` symbols; copying it does not produce a working diagram block. | Show it as a real multi-line `<pre>` | S | None |

### P3

| ID | Problem | Fix | Effort | Risk |
|---|---|---|---|---|
| UI-16 | Markdown tables in lessons appear as raw `\|` text (`components/Markdown.jsx:51-55`). | Avoid tables in lessons; `remark-gfm` is a new dependency and needs approval | S | Low |
| UI-17 | Links are 19–21 px high on phones (tables, brand, auth links). | Padding under 600 px | S | Low |
| UI-18 | Admin search placeholder is cut ("Имя пользователя или электр"). KK status tab "Шешілмеген" is slightly clipped at 360. | Wider field, shorter text | S | None |
| UI-19 | Tabs declare `role="tab"` but have no arrow keys or tab panels. | After the exam | M | Low |
| UI-20 | The KK price reads "₸ 4,990" (sign first, comma), unlike local habit. | Set the number format for `kk` | S | Low |

## Subjective recommendations

| ID | Recommendation | Priority | Effort |
|---|---|---|---|
| R-01 | The guest home page has no chess element: a title, two buttons, three text cards. A static board diagram (the component exists) would say what the product is at first sight. | P2 | S |
| R-02 | Teacher and admin home pages show a student-style "Your progress 1500". | P3 | S |
| R-03 | Submit buttons stretch across the card in the profile but not elsewhere. | P3 | S |
| R-04 | Cards use 8 px and 10 px radii and four near-identical styles. | P3 | S |
| R-05 | The puzzle list is 20 rows of `Puzzle #id`. Hiding names is intentional; a small position preview would help later. | P3 | L |

## Demo notes (behaviour is correct, but may raise questions)

- Solving a much easier puzzle shows "Rating change: +0" (Elo rounding). In the demo use "Next puzzle", which picks near the user's rating.
- Seeded `alex` is "Advanced" with no history. Register a new account to show the level being determined.
- CLAUDE.md records that both assignment deadlines in the team database pass before 22 December. Create a new assignment before showing homework. This was not rechecked in the real database.

## User journeys

| Role | Works well | Friction |
|---|---|---|
| Guest | Clear Register / Log in | Nothing to try without an account (guest mode is Phase 2) |
| New student | Test offered after registration and on the home page; steps and result are clear | UI-02, UI-03 |
| Returning student | "Next puzzle" and assignments on the home page | UI-02, UI-03 on a phone |
| Teacher | Invite code, requests, results table | UI-07, UI-09, UI-04 in the editor |
| Admin | Consistent lists with search, filters, pages | UI-01, UI-06, UI-10 |

## Multilanguage

All three languages render on every crawled page and fit on desktop. KK and RU add header height on small screens (UI-02). English appears in lessons, class texts and Lichess titles, which section 6.8 allows. This audit does not replace a native-speaker review of the Kazakh text.

## Frontend architecture

| Observation | Before the exam? |
|---|---|
| One 1237-line `styles.css` with color variables; a few hard-coded colors bypass them (`styles.css:1021, 1092, 1095, 1196`) | Fix the colors (UI-05, UI-06) |
| `.admin-search` is declared twice (`styles.css:1108, 1184`) | Optional merge |
| Pager written twice (`AdminParts.jsx:126`, `PuzzlesPage.jsx:143`), progress bar twice (`ClassPage.jsx:77`, `AssignmentParts.jsx:45`), eight hand-written tab lists | No. A `Tabs` component and reuse of `Pager` and `Progress` can follow |

No large refactoring is recommended before 22 December.

## Scores

**Overall: 6.5 / 10.** Clean, consistent and calm, with a good board and working flows. It loses points on the header, the clipped admin table, phone layout of puzzles and tables, and a generic look on the first screen. This is my judgement, not a measurement.

| Page | Score | Page | Score |
|---|---|---|---|
| Guest home | 6 | Lessons | 8 |
| User home | 7 | Lesson editor | 6 |
| Login / register | 8 | Puzzle list | 7 |
| Placement test | 8 | Puzzle board | 8 desktop, 5 phone |
| Profile | 7 | Puzzle form | 7 |
| Class catalog | 7 | Assignments and results | 8 |
| Public course | 8 | Leaderboards | 8 |
| Private class, join | 7 | Search | 7 |
| Premium | 8 | Admin panel | 6 |

## Ten most important improvements

1. UI-01: show all admin user actions.
2. UI-02: compact header.
3. UI-03: keep the move result visible.
4. UI-05: readable Premium badge.
5. UI-04: stop text from widening pages.
6. UI-07: remember the class tab.
7. UI-06: visible counters and active menu item.
8. UI-11 and UI-14: styled search fields and a favicon.
9. R-01: a board on the guest home page.
10. UI-08 and UI-10: clean not-found and error states.

## Recommended order

1. **CSS only, low risk:** UI-05, UI-06, UI-04, UI-11, UI-01.
2. **Small component changes:** UI-07, UI-08, UI-10, UI-12, UI-14, UI-15.
3. **Layout, then a full e2e run:** UI-02, UI-03, UI-09.
4. **If time remains:** R-01.
5. **After the exam:** UI-13, UI-19, R-05, component reuse.

Stop layout work by the evening of 21 December. After any change run `npm test`, `npm run check:i18n`, the build and `node scripts/e2e/run.cjs` on an isolated stack.

## Not checked

- Physical phones, touch gestures and on-screen keyboard; only viewport emulation.
- Chrome, Firefox, Safari; screen readers; 200 % zoom.
- The exam computer and projector, offline start on it.
- Dark theme in KK and EN, and at the other four sizes.
- Visual look of native `confirm` dialogs (their buttons follow the browser language).
- Pagination and very large data sets beyond the seed.
- The automated e2e, backend and frontend suites were not rerun: no code changed.
- Slides and presentation (outside the agent's scope).

## Verdict

**Ready to be demonstrated; not yet polished.** Nothing blocks the scripted demo on a laptop screen. Before the exam I would fix at least UI-01, UI-05 and UI-06 (minutes of work, visible to the examiner), then UI-02 if there is time for a full browser rehearsal afterwards. Show the demo on a desktop-size screen; do not present the phone layout as a strength until UI-02 and UI-03 are fixed.
