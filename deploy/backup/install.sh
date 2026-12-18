#!/usr/bin/env bash
# Installs (or updates) the daily backup of the production database as a systemd USER timer of the operator
# account. Idempotent; no sudo (needs `loginctl enable-linger` once so user timers run without a session).
#
#   bash deploy/backup/install.sh            # from a checkout of main
#   systemctl --user list-timers ott-db-backup.timer
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
BIN_DIR="${OTT_STATE_DIR:-/mnt/hd2tb/ott-prod}/bin"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"

install -d -m 700 "$BIN_DIR"
install -m 700 "$HERE/ott-db-backup.sh" "$BIN_DIR/ott-db-backup.sh"
install -d "$UNIT_DIR"
install -m 644 "$HERE/ott-db-backup.service" "$HERE/ott-db-backup.timer" "$UNIT_DIR/"
systemctl --user daemon-reload
systemctl --user enable --now ott-db-backup.timer
[ "$(loginctl show-user "$(id -un)" -p Linger --value 2>/dev/null)" = yes ] ||
  echo "warning: linger is off; run 'sudo loginctl enable-linger $(id -un)' so the timer runs without a login"
systemctl --user list-timers ott-db-backup.timer --no-pager
