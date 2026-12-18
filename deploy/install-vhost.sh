#!/usr/bin/env bash
# Installs the vhost versioned in this repo into the shared proxy nginx. Idempotent: copies and
# reloads only when the file changed; runs `nginx -t` before the reload and restores the previous
# file if the test fails (the other sites on the machine never get a broken config loaded).
#
#   cmp -> backup -> cp -> nginx -t -> (fails: restore, exit 1) -> nginx -s reload
#
#   PROXY_DIR=/mnt/hd2tb/proxy bash deploy/install-vhost.sh deploy/nginx/ott.conf
# Env:
#   PROXY_CONF_DIR   proxy conf.d (default: ${PROXY_DIR:-$HOME/proxy}/nginx/conf.d)
#   PROXY_CONTAINER  nginx container (default proxy-nginx)
#   VHOST_NAME       installed file name (default: the source file name)
set -euo pipefail
SRC="${1:?usage: install-vhost.sh <repo-vhost.conf>}"
DIR="${PROXY_CONF_DIR:-${PROXY_DIR:-$HOME/proxy}/nginx/conf.d}"
NGINX="${PROXY_CONTAINER:-proxy-nginx}"
DEST="$DIR/${VHOST_NAME:-$(basename "$SRC")}"

[ -f "$SRC" ] || { echo "not found: $SRC" >&2; exit 1; }
[ -d "$DIR" ] || { echo "proxy conf.d not found: $DIR" >&2; exit 1; }

if cmp -s "$SRC" "$DEST"; then
  echo "vhost unchanged: $DEST"
  exit 0
fi

# The `map $http_upgrade $connection_upgrade` may exist only ONCE per server.
MAP_RE='map[[:space:]]+\$http_upgrade[[:space:]]+\$connection_upgrade'
others=$(grep -lEs "$MAP_RE" "$DIR"/*.conf | grep -vx "$DEST" || true)
if grep -qE "$MAP_RE" "$SRC" && [ -n "$others" ]; then
  echo "the vhost defines the \$connection_upgrade map, which already exists in: $others. Remove it from the vhost." >&2
  exit 1
fi
if grep -q '\$connection_upgrade' "$SRC" && ! grep -qE "$MAP_RE" "$SRC" && [ -z "$others" ]; then
  echo "the vhost uses \$connection_upgrade, but no file in $DIR defines the map" >&2
  exit 1
fi

# Backup outside conf.d: `include conf.d/*.conf` would load a .bak.conf.
BACKUP_DIR="${VHOST_BACKUP_DIR:-$DIR/../conf-backups}"
mkdir -p "$BACKUP_DIR"
backup=""
if [ -f "$DEST" ]; then
  backup="$BACKUP_DIR/$(basename "$DEST").$(date +%Y%m%d%H%M%S)"
  cp -p "$DEST" "$backup"
fi
cp "$SRC" "$DEST"

if ! docker exec "$NGINX" nginx -t; then
  if [ -n "$backup" ]; then cp -p "$backup" "$DEST"; else rm -f "$DEST"; fi
  echo "nginx -t failed: $DEST restored, nothing reloaded" >&2
  exit 1
fi
docker exec "$NGINX" nginx -s reload
echo "vhost updated and nginx reloaded: $DEST${backup:+ (backup: $backup)}"
