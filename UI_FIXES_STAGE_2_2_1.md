# Stage 2.2.1: CR-05, CR-06, CR-07

2026-12-20, branch `feature/ui-stabilization`, not committed. No backend, rating, dependency or move handling changes.

## Verification

Fresh isolated rehearsal project `chess-s221b`, one run, no reruns.

| Check | Result |
|---|---|
| Browser: 8 suites × RU/KK/EN (the 24 previous combinations, extended with the new cases) | 24/24 passed |
| Backend tests | 183/183 |
| Frontend tests | 6/6 |
| `check:i18n` | OK, 566 keys (no new strings) |
| Frontend build | OK (the earlier >500 kB chunk warning remains) |
| `git diff --check` | clean |

The new cases live in `refresh.cjs` and `layout.cjs`, so the number of combinations is still 24. The team database was not touched.

## CR-05: sticky username covered the results

**Change.** `AssignmentPage.jsx` wraps the username in `.row-name`; up to 700px it is at most `min(12rem, 34vw)` wide and wraps anywhere. The full name stays in the text, the column stays sticky, the wide layout is unchanged. No overflow rules added.

**Measured name column** (two students, 12 puzzles): 142px at 360, 153px at 390, 450px at 1366 (one line). Before the fix the column was 345px (Codex).

**Regression** (`layout.cjs`): real membership of a long and a short username; every cell of every row is scrolled into view and checked with `elementFromPoint` near both its edges; names are not clipped; rows stay one line high at 1366. Failed on the unpatched table ("row 1 cell 1" and on).

## CR-06: an older GET overwrote a later success

**Change** (`useLoad.js`): a successful update drops the read that is on its way, good or failed, at once and not at the next render.

- `setData(fresh)`: drops the read; only if there was one, reads again (it may have carried other changes) and marks the page "saved" until that read succeeds. It is ignored if the page moved to another key.
- `mutate(patch)`: drops the read, patches, reads again as before.
- Writes are never repeated; key change, unmount and independent loads behave as before.

**Ordered network sequence in the test** (course page):

1. `POST join` → 200, Leave is shown.
2. `POST leave` → 200; `GET /api/classes/<id>/` (A) starts, the server answers, delivery is held.
3. `POST join` → 200, `setData`: A is dropped, `GET` (B) starts and returns.
4. A is delivered (first run: the real old 200; second run: an injected 500). Membership, member count and errors are checked before any reload.
5. Reload confirms the stored state. Writes: exactly the four joins and four leaves of the two rounds.

**Other consumers checked**

| Consumer | Finding |
|---|---|
| `ClassPage` join, leave, member decisions | covered by the hook |
| Invite code rotation | **same defect**: a late card read restored the old code. Fixed by the hook; rotation now patches only `join_code`, so an older rotation answer cannot bring back old counters. Regression added |
| Admin lists and own puzzles | **related defect**: a deletion finishing after the list was filtered again did not remove the row from the new list, so a failed re-read left it actionable. `mutate(patch, { everywhere: true })` for removal by id. Regression added |
| Teacher requests, class members | removal by id in the list the action was made in; both re-read afterwards |
| Lesson "read", teacher request, plan, onboarding | `setData`, covered by the hook; onboarding side effects are skipped for a dropped read (`isCurrent`) |
| Join page | `mutate` / `reload`, covered |
| Lists that only read (classes, assignments, rankings, search, picker) | no writes |

`PuzzlePage` does not use `useLoad` and was not changed here.

**Failed before the fix:** "a late successful read undid the join", "a late read brought the old invite code back", "a deleted user is still listed".

## CR-07: board bottom below the window

**Change.** New `hooks/useBoardRoom.js` measures the height left under the header and the warning (`ResizeObserver`, window resize) and sets `--board-room`. The board is `min(previous formula, measured room)`, 260–600px, so it changes only where it did not fit. Within one window size and language the room only shrinks, so the board does not grow when the warning disappears after the first move. No scaling, the warning is not hidden.

| New student, /puzzles/1 | Before: side, bottom | After: side, bottom |
|---|---|---|
| KK 1280×720 | 500, 734 | 474, 708 |
| KK 1280×640 | 420, 654 | 394, 628 |
| RU 900×600 | 330, 610 | 307, 587 |
| KK 1366×768 | 548, 710 | 548, 710 |

Phones are unchanged (390×844: board bottom 535; 360×800: 505).

**Regression** (`layout.cjs`): short and long username, six sizes including the three new ones, RU/KK/EN; warning top and board bottom inside the window, square board of at least 260px, no horizontal overflow, the same board size after the puzzle is solved. Failed on the unpatched page (KK 734/720 and 654/640).

## Changed files

`hooks/useLoad.js`, `hooks/useBoardRoom.js` (new), `pages/ClassPage.jsx`, `pages/AssignmentPage.jsx`, `pages/PuzzlePage.jsx`, `components/AdminParts.jsx`, `styles.css`, `scripts/e2e/refresh.cjs`, `scripts/e2e/layout.cjs`, `CLAUDE.md`. No existing assertion was removed or weakened.

Screenshots: `ui-audit-stage-2-2-1/`. "Before" board images were taken on the patched build with the old CSS formula injected (the numbers match Codex's); "before" results images were taken before the patch.

## Limitations

- On very low windows the board is smaller than before (307px at 900×600); below about 260px of free height the page scrolls.
- After the warning disappears on a low window the board keeps its smaller size until a resize or reload.
- If two writes to one card answer out of order, `setData` can show the older answer until the next read. Only one such pair exists in the UI (invite rotation), and it now patches the code only.
- Checked in Edge only; no physical devices or screen readers.
