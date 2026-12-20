# Browser rehearsal

Run from the repository root on Windows with Node, Microsoft Edge, Docker Compose supporting !override and !reset, and the regular project images built locally. The application has no additional production dependencies. Install the runner in a separate temporary folder. The browser project uses its own PostgreSQL volume and publishes only Vite on loopback. Do not use a personal database. The scenarios create test accounts, classes and attempts.

```powershell
npm.cmd install --prefix "$env:TEMP/chess-browser-deps" --ignore-scripts --no-audit --no-fund playwright-core@1.66.1
$env:NODE_PATH = "$env:TEMP/chess-browser-deps/node_modules"
docker compose -p chess-browser -f docker-compose.yml -f compose.rehearsal.yml -f scripts/e2e/browser.yml up -d --no-build --pull never --wait
# Wait for Vite to respond on http://127.0.0.1:15173 before running the tests.
node scripts/e2e/run.cjs
docker compose -p chess-browser -f docker-compose.yml -f compose.rehearsal.yml -f scripts/e2e/browser.yml down
```

Use a new Compose project name in both commands for a fresh seed. The runner assumes the first two puzzles are the first two rows in the repository fixture. It reads the fixture to play moves on the board. The browser performs registration, login, moves and other writes through the UI. The network suite deliberately stalls a response, simulates 502 responses and switches one browser context offline.

To rerun a subset, specify comma-separated languages followed by scenario names, for example `node scripts/e2e/run.cjs ru,kk classroom network`. A failed scenario sets the process exit code to 1. Check the output of the Node command before shutting down the stack.

| Suite | Main checks |
|---|---|
| student | Registration, questionnaire, three placement puzzles, recommendations, public course progress, solution replay, search, rankings, profile, password change, teacher request, email login and role guard |
| practice | Guest and invalid login, skip, localized puzzle labels in the list and on the board, puzzle status and level filters, pagination, failure, placement cutoff, next puzzle and calibration after ten rated attempts |
| classroom | Teacher puzzle CRUD and promotion, narrow-screen puzzle list, invite code rotation and link, Premium, withdrawal and decisions, class ranking, reading, assignment results, retry, late work, membership removal and cleanup |
| network | Stale tab, reload, stalled final move, retry, failed refresh, offline board, session recovery and language save error |
| admin | Dashboard, CRUD for users, public courses, lessons and puzzles, search and filters, role requests including a delayed response after switching tabs, disabled users and deletion rules |

Selected screens also check for horizontal overflow at 375 pixels. These checks do not evaluate typography, every translation or touch behavior on physical devices.
