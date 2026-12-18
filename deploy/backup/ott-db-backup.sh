#!/usr/bin/env bash
# pg_dump of the production Postgres (container ott-prod-db) with retention. Used by:
#   - the daily systemd timer (deploy/backup/ott-db-backup.timer, installed by install.sh);
#   - the deploy workflow, right before the migrations (OTT_BACKUP_DIR=.../pre-deploy).
#
# Custom-format dump (compressed, restorable with pg_restore), checked with `pg_restore --list` before it
# replaces anything. No credentials here: pg_dump runs INSIDE the container with its own POSTGRES_* env.
#
# Env (all optional):
#   OTT_DB_CONTAINER           Postgres container                     (default ott-prod-db)
#   OTT_BACKUP_DIR             destination folder                     (default /mnt/hd2tb/ott-prod/backups/daily)
#   OTT_BACKUP_RETENTION_DAYS  delete dumps older than N days ...     (default 14)
#   OTT_BACKUP_KEEP_MIN        ... but always keep the newest N       (default 7)
#   OTT_BACKUP_LABEL           suffix in the file name (e.g. a sha)   (default empty)
# Restore: README, "Backups".
set -euo pipefail

CONTAINER="${OTT_DB_CONTAINER:-ott-prod-db}"
DIR="${OTT_BACKUP_DIR:-/mnt/hd2tb/ott-prod/backups/daily}"
RETENTION_DAYS="${OTT_BACKUP_RETENTION_DAYS:-14}"
KEEP_MIN="${OTT_BACKUP_KEEP_MIN:-7}"
LABEL="${OTT_BACKUP_LABEL:-}"
PREFIX=ott-prod-db

log() { echo "[ott-backup] $*"; }
fail() { echo "[ott-backup] ERROR: $*" >&2; exit 1; }

for v in "$RETENTION_DAYS" "$KEEP_MIN"; do
  [[ "$v" =~ ^[0-9]+$ ]] || fail "invalid retention value '$v' (integers only)"
done
[[ "$LABEL" =~ ^[A-Za-z0-9._-]*$ ]] || fail "invalid label '$LABEL'"

umask 077
mkdir -p "$DIR"

# One run at a time (timer + deploy, or a manual run).
exec 9>"$DIR/.lock"
flock -n 9 || fail "another backup is running in $DIR"

[ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null)" = true ] ||
  fail "container '$CONTAINER' is not running"

target="$DIR/$PREFIX-$(date -u +%Y%m%dT%H%M%SZ)${LABEL:+-$LABEL}.dump"
partial="$target.partial"
trap 'rm -f "$partial"' EXIT

log "dumping $CONTAINER to $target"
docker exec "$CONTAINER" sh -c \
  'pg_dump --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --format=custom --compress=6 --no-owner' >"$partial"

# A truncated or corrupt dump fails here, before it counts as a backup.
docker exec -i "$CONTAINER" pg_restore --list <"$partial" >/dev/null || fail "the dump failed pg_restore --list"

mv "$partial" "$target"
trap - EXIT
log "ok: $(du -h "$target" | cut -f1)"

# Retention: newest KEEP_MIN always stay; older ones go once they pass RETENTION_DAYS.
mapfile -t dumps < <(find "$DIR" -maxdepth 1 -type f -name "$PREFIX-*.dump" -printf '%T@ %p\n' | sort -rn | cut -d' ' -f2-)
removed=0
for i in "${!dumps[@]}"; do
  [ "$i" -lt "$KEEP_MIN" ] && continue
  f="${dumps[$i]}"
  if [ -n "$(find "$f" -maxdepth 0 -mtime +"$RETENTION_DAYS")" ]; then
    rm -f -- "$f"
    removed=$((removed + 1))
    log "retention: removed $(basename "$f")"
  fi
done
log "done: $((${#dumps[@]} - removed)) dump(s) in $DIR"
