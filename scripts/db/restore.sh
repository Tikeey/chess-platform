#!/bin/sh
# Replace the whole database with a backup (runs inside the db container):
#   docker compose exec db sh /scripts/restore.sh <name>
# The current data is saved first, and a failed restore changes nothing.
# Restart the backend afterwards: it applies migrations newer than the backup.
set -eu
if [ $# -ne 1 ]; then
  echo "usage: restore.sh <name>; available backups:" >&2
  ls /backups >&2
  exit 1
fi
file="/backups/${1%.sql}.sql"
if [ ! -f "$file" ]; then
  echo "no such file: backups/${file##*/}" >&2
  exit 1
fi
sh /scripts/backup.sh "before-restore-$(date +%Y%m%d-%H%M%S)"
{
  echo "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
  cat "$file"
} | PGOPTIONS="-c client_min_messages=warning" psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -q -v ON_ERROR_STOP=1 --single-transaction > /dev/null
echo "restored backups/${file##*/}; now run: docker compose restart backend"
