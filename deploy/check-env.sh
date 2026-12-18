#!/usr/bin/env bash
# Checks the production .env before a deploy. READ-ONLY: the file is managed by hand on the server
# (the deploy runner may read it, never write it). Prints variable NAMES only, never values.
#   bash deploy/check-env.sh /mnt/hd2tb/ott-prod/.env
set -euo pipefail
F="${1:?usage: check-env.sh <env-file>}"
REQUIRED="POSTGRES_USER POSTGRES_PASSWORD POSTGRES_DB DATABASE_URL JWT_SECRET"
RECOMMENDED="SETUP_TOKEN CORS_ORIGINS"

[ -r "$F" ] || { echo "::error::$F missing or not readable by $(id -un)"; exit 1; }
# Other users must not read it (group bits may show an ACL mask for the runner user).
[ $(( 0$(stat -c '%a' "$F") & 07 )) -eq 0 ] || { echo "::error::$F is readable by others: chmod o= $F"; exit 1; }

value() { sed -n "s/^$1=//p" "$F" | tail -n1; }
missing=""
for k in $REQUIRED; do [ -n "$(value "$k")" ] || missing="$missing $k"; done
[ -z "$missing" ] || { echo "::error::required variables empty or missing in $F:$missing"; exit 1; }
for k in $RECOMMENDED; do [ -n "$(value "$k")" ] || echo "::warning::recommended variable empty in $F: $k"; done
echo "env ok: $F"
