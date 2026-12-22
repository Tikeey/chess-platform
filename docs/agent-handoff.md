# 64 Squares maintenance handoff

The current exam baseline is v1.1.0. Preserve v1.0.0 as the original release. See the README for the optional phone hotspot and local fallback. Design 01–07 is integrated. The previous parallel assignments and branch instructions are closed. Read [the specification](../CLAUDE.md) and [exam guide](exam.md) before proposing changes.

- Preserve the release tag. Start a new branch from updated main for each approved change. Coordinate ownership of shared layout, locale files, models and scripts.
- Keep the demo local. The owner controls release, merges and database changes. Never reset the demo or delete its volumes. Use [isolated browser tests](../scripts/e2e/README.md) with a distinct Compose project and one browser stack per port.
- Run the checks in the exam guide. For search changes verify all three locales and rebuild generated labels with `python scripts/search_labels.py` if needed. Verify private previews and keep solutions out of search.
- Keep local reports and screenshots outside version control. Do not publish backups, personal account details or session data.
- Defer hosting, real payments, XP, streaks and underdog rules pending product decisions. OQ-4, OQ-7 and OQ-8 remain frozen.
