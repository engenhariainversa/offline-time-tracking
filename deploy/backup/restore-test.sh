#!/usr/bin/env bash
# Restores a dump into a THROWAWAY Postgres container and compares the row count of every table with the
# live database. Never touches ott-prod-db's data: the live side is read-only (SELECT count(*)).
#
#   bash deploy/backup/restore-test.sh [dump]    # default: newest dump in /mnt/hd2tb/ott-prod/backups/daily
# Differences are expected only if someone wrote to production after the dump.
set -euo pipefail
DIR="${OTT_BACKUP_DIR:-/mnt/hd2tb/ott-prod/backups/daily}"
LIVE="${OTT_DB_CONTAINER:-ott-prod-db}"
DUMP="${1:-$(ls -1t "$DIR"/ott-prod-db-*.dump | head -n1)}"
[ -s "$DUMP" ] || { echo "no dump found ($DUMP)" >&2; exit 1; }
# Throwaway name prefix (test-*): never a production name.
NAME="test-ott-restore-$$"
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT

echo "restoring $DUMP into throwaway container $NAME"
docker run -d --name "$NAME" --network none -e POSTGRES_PASSWORD=throwaway -e POSTGRES_DB=restore_test \
  postgres:16-alpine >/dev/null
# pg_isready already answers during the image's temporary init server: wait for the init to finish first.
for _ in $(seq 1 60); do
  docker logs "$NAME" 2>&1 | grep -q 'PostgreSQL init process complete' &&
    docker exec "$NAME" pg_isready -U postgres -d restore_test -q && break
  sleep 1
done
docker exec -i "$NAME" pg_restore -U postgres -d restore_test --no-owner --exit-on-error <"$DUMP"

COUNT_SQL="SELECT string_agg(format('%s=%s', t, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM public.%I', t), false, true, '')))[1]::text), ' ' ORDER BY t) FROM (SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public') s"
restored=$(docker exec "$NAME" psql -U postgres -d restore_test -Atc "$COUNT_SQL")
live=$(docker exec "$LIVE" sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "$0"' "$COUNT_SQL")
echo "restored: $restored"
echo "live:     $live"
[ -n "$restored" ] || { echo "restore produced no tables" >&2; exit 1; }
if [ "$restored" = "$live" ]; then echo "restore test OK: same tables and row counts"; else
  echo "restore test: row counts differ (writes after the dump?)" >&2; exit 1; fi
