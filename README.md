# 64 Squares

The current version adds web notifications after v1.0.0. Run the normal Compose startup to apply the additive migration. Only new events generate alerts. Open the bell to read assignments, admission requests and teacher applications or their outcomes. The first 30 items appear with unread items first. The exam guide describes the current version. The original exam release remains available under v1.0.0.

Local exam project for *Basics of Information Systems*. Students learn from courses, solve chess puzzles and track their rating. Teachers manage private classes and assignments. Administrators manage accounts and content. The interface supports English, Kazakh and Russian.

## Start from the repository root

Install Docker Desktop with Compose. For a new checkout, use an internet connection to download base images and dependencies.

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
