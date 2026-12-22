# Browser rehearsal

Run `node scripts/e2e/run.cjs en,ru,kk search` against the isolated seeded stack to check global search. The long-name, reordered response and failed-request cases use browser interception. After editing puzzle theme translations, run `python scripts/search_labels.py` from the repository root and include the updated backend vocabulary. Verify it with `python scripts/search_labels.py --check`.

Run `node scripts/e2e/run.cjs ru,kk,en session` on the isolated stack to check delayed placement responses and language changes across logins.

Run from the repository root on Windows with Node, Microsoft Edge, Docker Compose supporting !override and !reset, and the regular project images built locally. The application has no additional production dependencies. Install the runner in a separate temporary folder. The browser project uses its own PostgreSQL volume and publishes only Vite on loopback. Do not use a personal database. The scenarios create test accounts, classes and attempts.

```powershell
npm.cmd install --prefix "$env:TEMP/chess-browser-deps" --ignore-scripts --no-audit --no-fund playwright-core@1.66.1
$env:NODE_PATH = "$env:TEMP/chess-browser-deps/node_modules"
docker compose -p chess-browser -f docker-compose.yml -f compose.rehearsal.yml -f scripts/e2e/browser.yml up -d --no-build --pull never --wait
# Wait for Vite to respond on http://127.0.0.1:15173 before running the tests.
node scripts/e2e/run.cjs
docker compose -p chess-browser -f docker-compose.yml -f compose.rehearsal.yml -f scripts/e2e/browser.yml down
```

## Frontend checks inside the running stack

`npm test` and `npm run build` may run inside the rehearsal frontend; the dev server must keep working afterwards. Check it on a fresh stack before anything has opened the page (an earlier request keeps the modules in memory and hides a broken cache):

```powershell
docker compose -p chess-browser -f docker-compose.yml -f compose.rehearsal.yml -f scripts/e2e/browser.yml exec -T frontend npm test
```

```powershell
docker compose -p chess-browser -f docker-compose.yml -f compose.rehearsal.yml -f scripts/e2e/browser.yml exec -T frontend npm run build
```

```powershell
node scripts/e2e/smoke.cjs
```

The smoke check opens the login form in a new browser context and fails on any 4xx/5xx response, page error or missing form. A test that starts its own Vite server must give it a separate `cacheDir` (see `frontend/scripts/roles.test.mjs`).

## Notes

Use a new Compose project name in both commands for a fresh seed. The runner assumes the first two puzzles are the first two rows in the repository fixture. It reads the fixture to play moves on the board. The browser performs registration, login, moves and other writes through the UI. The network suite deliberately stalls a response, simulates 502 responses and switches one browser context offline.

To rerun a subset, specify comma-separated languages followed by scenario names, for example `node scripts/e2e/run.cjs ru,kk classroom network`. A failed scenario sets the process exit code to 1. Check the output of the Node command before shutting down the stack.

| Suite | Main checks |
|---|---|
| student | Registration, questionnaire, three placement puzzles, recommendations, public course progress, solution replay, search, rankings, profile, password change, teacher request, email login and role guard |
| practice | Home page while the placement test is running (resume, refused rated move, failed and slow state, stages of the test), guest and invalid login, skip, localized puzzle labels in the list and on the board, puzzle status and level filters, pagination, failure, placement cutoff, next puzzle and calibration after ten rated attempts |
| classroom | Teacher puzzle CRUD and promotion, narrow-screen puzzle list, invite code rotation and link, Premium, withdrawal and decisions, class ranking, reading, assignment results, retry, late work, membership removal and cleanup |
| ui | Admin table width, premium and menu contrast, load errors with retry, late answers, long text, FEN sample, labels |
| network | Stale tab, reload, stalled final move, retry, failed refresh, offline board, session recovery and language save error |
| admin | Dashboard, CRUD for users, public courses, lessons and puzzles, search and filters, role requests including a delayed response after switching tabs, disabled users and deletion rules |

Two more suites cover stage 2.2 and the review before it. `refresh` checks that a change followed by a failed refresh leaves nothing to repeat, and that outdated results cannot be clicked. `layout` checks the header, side rail and menu, the home page states at 320–1920 pixels in both themes, the board and result positions, promotion from the keyboard, class tabs in the address, missing records and phone tables, and the guest pages: log in and sign up, a class invitation through every link to the class card, and error messages following the language, and the class, lesson and assignment pages with the longest names (overflow, contrast, next step, keyboard focus, what an outsider sees); it prints its measurements. `ui`, `refresh` and `layout` run after the others because they share the admin account.

The sixth suite, `ui`, covers the interface fixes: admin tables at 1366 and 1920, contrast in both themes, failed loads and recovery (it injects HTTP 500 in the browser), long usernames, titles and links on phones, the lesson editor sample and uncut labels at 360 pixels.

Selected screens also check for horizontal overflow at 375 pixels. These checks do not evaluate typography, every translation or touch behavior on physical devices.

Run `node scripts/e2e/run.cjs en,ru,kk notifications` separately on an isolated seed. The teacher publishes an assignment and aigerim opens it from the bell. The test checks panel bounds and read state across reloads.

## Hotspot rehearsal with three devices and a separate applicant session

Use a new isolated Compose project. The final browser overlay binds the preview to loopback only. LAN_IP below is a placeholder for Compose interpolation. Run once per fresh seed with the runner dependencies configured above.

```powershell
$env:LAN_IP = "192.168.1.10"
docker compose -p chess-hotspot-test -f docker-compose.yml -f compose.lan.yml -f compose.rehearsal.yml -f scripts/e2e/browser.yml up -d --no-build --pull never --wait
node scripts/e2e/run.cjs en hotspot
docker compose -p chess-hotspot-test -f docker-compose.yml -f compose.lan.yml -f compose.rehearsal.yml -f scripts/e2e/browser.yml down
Remove-Item Env:LAN_IP
```

This tests the preview build with independent sessions, polling of assignments, notifications, results, ranking, role approvals and membership requests. It also checks that a draft title and an intermediate board position survive a polling interval and that reconnection after a brief offline period works. Use a separate fresh project per language so each solution is rated. Check real hotspot routing with the second PC and phone separately.
