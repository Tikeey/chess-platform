#!/bin/sh
# Save the whole database to backups/ on the host (runs inside the db container):
#   docker compose exec db sh /scripts/backup.sh [name]
set -eu
name="${1:-chess-$(date +%Y%m%d-%H%M%S)}"
file="/backups/${name%.sql}.sql"
if [ -e "$file" ]; then
  echo "backups/${file##*/} already exists, choose another name" >&2
  exit 1
fi
# Write to a temporary name first, so a failed dump never looks like a good backup.
trap 'rm -f "$file.part"' EXIT
pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges > "$file.part"
mv "$file.part" "$file"
echo "saved backups/${file##*/}"
