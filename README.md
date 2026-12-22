# 64 Squares · v1.1.0

This release adds web notifications, two-second polling and an opt-in [phone hotspot demo](#three-devices-on-a-phone-hotspot). Local startup binds both ports to loopback. Only the host needs Docker. All three devices share the host database. Run the normal Compose startup to apply the additive migration. Only new events generate alerts. Open the bell to read assignments, admission requests and teacher applications or their outcomes. The first 30 items appear with unread items first. The exam guide describes the current version. The original exam release remains available under v1.0.0.

Local exam project for *Basics of Information Systems*. Students learn from courses, solve chess puzzles and track their rating. Teachers manage private classes and assignments. Administrators manage accounts and content. The interface supports English, Kazakh and Russian.

## Start from the repository root

Install Docker Desktop with Compose supporting !override (2.24.4 or newer for the hotspot overlay). For a new checkout, use an internet connection to download base images and dependencies.

```sh
docker compose up -d --build --wait
```

Open [64 Squares](http://localhost:5173) and check [API health](http://localhost:8000/api/health/). Allow Vite a few seconds after Compose returns. The backend applies migrations and seeds an empty user database automatically. A fresh installation has nine demo accounts and 200 bundled Lichess puzzles. Local demo logins are defined in [seed_demo.py](backend/apps/core/management/commands/seed_demo.py). Use separate browser profiles for different roles.

For the exam computer with images and dependencies cached, start Docker Desktop first and run

```sh
docker compose up -d --no-build --pull never --wait
docker compose ps
```

Do not prune Docker data before the exam. Stop with `docker compose stop`. The persistent PostgreSQL volume is `chess-platform_pgdata`. Never use `down -v` on the demo stack. The Git tag contains source and seed fixtures. It does not contain Docker images, private backups or live account history.

## Data protection

Run `docker compose exec -T db sh /scripts/backup.sh` before changing data. Store the resulting SQL file privately. To intentionally **replace** the current database, put a trusted dump in backups/, run `docker compose exec -T db sh /scripts/restore.sh NAME` with its base name and restart the backend with `docker compose restart backend`. Restore takes a safety copy. Use a separate project for browser tests.

## Guide

- [Exam criteria, architecture, metrics and walkthrough](docs/exam.md)
- [Entity relationships](docs/er-diagram.md) and [read-only demonstration queries](scripts/db/exam.sql)
- [Product rules and API reference](CLAUDE.md) and [maintenance handoff](docs/agent-handoff.md)
- [Isolated browser tests](scripts/e2e/README.md)

This is a local teaching environment. Default credentials, development servers and debug settings require a trusted environment. Premium is a simulation. Public hosting and real payments are outside this release.

## Three devices on a phone hotspot

Use a password-protected personal hotspot with only trusted demo participants. Connect both PCs to it. Only the host PC needs this checkout and Docker Desktop. The second PC and the phone use their browsers. Keep the host awake and connected throughout.

Run from the project root on the host after the first normal build. The script uses cached images and the existing database. It shows the detected Wi-Fi profile and asks for YES before sharing.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\hotspot.ps1
```

Use the printed Wi-Fi URL on all three devices, including the host if sharing invitation links. Copy the link manually if the HTTP browser blocks clipboard access. The address may change after reconnecting. Run the script again on the new network. With multiple Wi-Fi addresses use -Address followed by the host PC's Wi-Fi IPv4 address.

1. Host PC signed in as teacher creates a new group A assignment with a future deadline.
2. Second PC signed in as admin shows the custom dashboard and user roles.
3. Phone signed in as aigerim opens the bell, selects the new assignment and solves a puzzle. Keep the results table open on the host and watch it update automatically. Save the first rated attempt for the presentation.

If a device cannot load the page, enter the full http:// address including :5173. Check that both PCs are on the same hotspot, with no guest or client isolation. Check Windows Firewall for Docker Desktop on that interface. Do not disable the firewall. If the hotspot blocks peer access, use a trusted router or the local fallback in independent browser profiles.

To stop sharing and continue locally, run the following command. To stop all services instead, use `docker compose stop`.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\hotspot.ps1 -LocalOnly
```

Only the frontend is published on the selected Wi-Fi address. It serves a Vite preview build and proxies /api to Django with debug disabled. HTTP traffic is unencrypted. Use demo credentials only. Do not use this configuration for public hosting. Stop the services before switching Wi-Fi networks.

### Live updates

After updating client code in an existing LAN preview, run `docker compose restart frontend` while the LAN stack is running. Wait for the preview build and reopen the site once on each device. A normal start may reuse a running preview.

Visible tabs poll notifications, account state and active data views every two seconds, with an immediate check on reconnect or return to the tab. A slow request can extend the interval. Changes to assignments, results, rankings and requests do not require a page reload. In-progress chess boards and edit forms keep local state. Polling never submits moves or repeats a write.
