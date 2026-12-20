# Review fixes (stage 2.1.1) and adaptive layout (stage 2.2), 20 December 2026

Executor: Claude Code. Reviewer: Codex.

Branch `feature/ui-stabilization` (from `feature/translation-review`, PR #15 open). Nothing is committed or pushed; no PR. Stage 2.3 was not started. No new dependencies; no backend, model, API or business logic changes. The team's database was not touched: checks ran in separate Compose projects.

## Results

| Check | Result |
|---|---|
| Backend tests | 183 passed (backend code unchanged) |
| `npm test` | 6 passed |
| `npm run check:i18n` | 566 keys in en, ru, kk |
| `npm run build` | passed (in a container) |
| Browser scenarios | 24 of 24 passed: the previous 18 and `refresh` and `layout` in three languages. `classroom` and `ui` were rerun after the expectation updates listed below; application code did not change between the runs |
| Audit crawl, light and dark, RU/KK/EN, six sizes | 2916 measurements: 0 page overflow, 0 contrast failures, 0 console errors, 0 load failures, 0 unlabeled fields. The only clipped item is a long e-mail inside an ordinary input on the admin user form |

# Part 1. Codex's remarks

## CR-01: a handled record stayed actionable after a failed refresh

- **Change:** `useLoad` has `mutate(patch)`: after the server accepts a change the data is patched at once, then read again with GET. Until that read succeeds, `saved` is true and the error box says "The change was saved, but the data could not be refreshed. Retry only reads it again."
- **Applied to:** teacher requests; join requests, decline and removal of members; asking to join and withdrawing (class page and invite page, which failed silently before); leaving a class; deletion in the admin users, classes, lessons and puzzles lists and in "My puzzles". The class card counters are patched too.
- **Also:** each row has its own busy state. Before, starting a second decision re-enabled the first row's buttons, and delete buttons were never disabled.
- **Forms** (create and edit) navigate away after success and have no second request, so they were not changed.
- **Check:** suite `refresh` fails every following GET, then asserts before Retry that the row is gone and the message is shown, and counts exactly one changing request before and after Retry.
- **Remaining:** if the response of the change itself is lost, the outcome is unknown: the row stays, as before.

## CR-02 and CR-03: outdated results stayed interactive

- **Change:** `useLoad` returns `stale` when the shown data belongs to another request. `StaleGuard` keeps such results visible but dimmed, `inert` (no mouse, keyboard or screen reader access), with "Updating…". This already covers the 300 ms debounce pause. Search fields stay usable; debounce and dropping of late answers are unchanged.
- **Applied to:** every consumer of `keepPrevious`: admin lists and "My puzzles", `PuzzlePicker`, the search page. "Nothing found" is not shown while a newer answer is awaited; search tab counts show "…".
- **Check:** `refresh` holds the response and asserts during the wait that the old control cannot be hit or focused; also clearing the picker and returning to an earlier query.

## CR-04: terminology

`admin.users.search` is now «Имя или почта» (ru) and «Аты немесе пошта» (kk), as suggested. Both fit at 360 px (suite `ui`). The students should still confirm the Kazakh texts, including the new ones of this stage.

## Found on the way

The Kazakh `classroom` scenario failed once: submitting an invite code before the class list had loaded was overridden by the automatic choice of the default tab. The same race existed before stage 2.1. Fixed in `pages/ClassesPage.jsx`.

# Part 2. Stage 2.2

## UI-02: header

| Width | Before | After |
|---|---|---|
| 1920 and 1366 | up to 114 px | 62 px, one row (student and admin) |
| 1024 | 114–151 px | 106 px, two rows |
| 768 | 151–195 px | 57 px |
| 390 and 360 | 243–325 px | 57 px |

- Wide screens: name, language and log out stay reachable; role, Premium, profile link and log out moved into an account menu (the name and rating stay in the header). "Profile" left the section links.
- Below 900 px: name, language and a menu button. The menu holds search, sections, role, rating, profile and log out. It closes on Escape (focus returns to the button), on a click or focus outside and after navigation; closed content is `hidden`, so it takes no focus. `aria-expanded` and a translated name are set.
- **Files:** `components/Layout.jsx`, `hooks/useDisclosure.js`, `hooks/useMediaQuery.js`, `styles.css`, `nav.menu` in the locales.

## UI-03: board and feedback

| Window | Board side | Board bottom |
|---|---|---|
| 1920×1080 | 594 | 780 |
| 1366×768, new student with the warning | 548 | 734 |
| 1024×768 | 498 | 732 |
| 390×844 | full width | 535 (result 545–631, "Next puzzle" ends at 681) |
| 360×800 | full width | 505 (result 515–601, "Next puzzle" ends at 651) |

- The board size follows the window height (no CSS transforms). On wide screens the title, result and actions are beside the board; on phones the order is title, board, result, actions, then themes and the source link. After a move on a phone the result is scrolled into view if needed.
- The placement warning is a highlighted box directly above the board.
- Server checks, Elo, attempt rules and recovery are unchanged; the existing `network`, `student`, `practice` and `classroom` suites cover them.
- **Remaining:** in windows lower than about 540 px the board keeps its 320 px minimum and the page scrolls. Lesson and assignment puzzles share this page and were checked by the existing scenarios, not measured separately.

## UI-07: class tabs

The tab is in `?tab=`, so Back, Forward and reload keep it. An unknown or unavailable tab shows the lessons. "Back to the class" from an assignment (and deleting one) opens the assignments tab. The member sub-filter is not stored.

## UI-08: missing records

`components/NotFoundRecord.jsx` for a class, lesson, assignment and puzzle: a translated message and a link back, no Retry. Network errors and 5xx keep Retry. The puzzle page now retries the request instead of reloading the whole page.

## UI-09: tables on phones

Up to 700 px each row becomes a block (name, labelled values, actions) for members and requests, both rankings, the four admin lists, teacher requests and "My puzzles". The assignment results grid and other tables scroll sideways, with a shaded edge; the student's name column stays in place. Desktop tables are unchanged.

**Remaining:** with rows drawn as blocks, some screen readers (notably Safari's) may stop announcing table structure; the values carry their labels. The puzzle list and search results keep the table form.

## UI-12: promotion

Focus starts on the first piece, arrows and Tab move, Escape and Cancel close without a request, and focus returns to the board. All four pieces are checked from the keyboard. As before, the chooser covers the lower part of the board.

## Changes to existing tests

- `student.cjs`: opens the account menu before "Log out".
- `ui.cjs`: the long-name check looks in the phone menu at 360 and at the truncated header name at 1366 (the header has no name on phones now). The check that the name does not cover the log out button was dropped because they are no longer in one row.
- `classroom.cjs`: after deleting an assignment the expected address now ends in `?tab=assignments` (UI-07).
- `ui.cjs`: the placeholder check skips the search field inside the closed menu and measures it in the open menu instead.
- `run.cjs`: two new suites. Other assertions are unchanged.

## Screenshots

`ui-audit-stage-2-2/`.

## Not checked

Physical phones and touch dragging, browsers other than Edge, screen readers, 200 % zoom, the exam projector.

## Own assessment

**8 / 10.** The four remarks and all six tasks are covered by automatic checks, and the laptop case (1366×768) now fits without scrolling. The risk is the size of the change two days before the exam: the header, the puzzle page and data loading are all on the demo path, so a manual run-through of the demo script is advisable.
