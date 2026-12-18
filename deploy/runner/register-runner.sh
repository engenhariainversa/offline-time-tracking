#!/usr/bin/env bash
# Registers the production deploy runner on jarvis as a systemd service running as the dedicated user
# ott-deploy. Run it ONCE, as the operator (not root), in an interactive terminal: it calls sudo itself
# (asks for the password) and gh (must be logged in with admin on the repo). Idempotent: rerunning skips
# what is already done.
#
#   bash deploy/runner/register-runner.sh
#
# What it does: user ott-deploy (system, no login shell, docker group) -> root-owned job-started hook ->
# runner download (sha256 checked) and registration -> service in github-runners.slice -> ACLs for the
# production .env and the pre-deploy backups -> waits until GitHub shows the runner online.
set -euo pipefail

REPO=engenhariainversa/offline-time-tracking
RUNNER_USER=ott-deploy
RUNNER_DIR=/mnt/hd2tb/github-runner-ott
RUNNER_NAME=jarvis-ott
LABELS=ott,jarvis,prod
VERSION=2.338.2
HOOK=/usr/local/lib/ott-runner/job-started.sh
STATE_DIR=/mnt/hd2tb/ott-prod
UNIT="actions.runner.${REPO/\//-}.$RUNNER_NAME.service"
HERE="$(cd "$(dirname "$0")" && pwd)"
ME=$(id -un)

[ "$(id -u)" != 0 ] || { echo "run as the operator, not root (the script calls sudo itself)" >&2; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "gh is not logged in" >&2; exit 1; }
sudo -v

echo "== user $RUNNER_USER"
if ! id "$RUNNER_USER" >/dev/null 2>&1; then
  sudo useradd --system --home-dir "$RUNNER_DIR" --no-create-home --shell /usr/sbin/nologin \
    --groups docker "$RUNNER_USER"
fi
id "$RUNNER_USER"

echo "== job-started hook (root-owned)"
sudo install -D -o root -g root -m 755 "$HERE/job-started.sh" "$HOOK"

echo "== runner files in $RUNNER_DIR"
if [ ! -x "$RUNNER_DIR/config.sh" ]; then
  tmp=$(mktemp -d)
  tarball="actions-runner-linux-x64-$VERSION.tar.gz"
  curl -fsSL -o "$tmp/$tarball" "https://github.com/actions/runner/releases/download/v$VERSION/$tarball"
  want=$(gh api "repos/actions/runner/releases/tags/v$VERSION" \
    --jq ".assets[] | select(.name==\"$tarball\") | .digest" | sed 's/^sha256://')
  echo "$want  $tmp/$tarball" | sha256sum -c -
  sudo install -d "$RUNNER_DIR"
  sudo tar -xzf "$tmp/$tarball" -C "$RUNNER_DIR"
  rm -rf "$tmp"
fi
sudo chown -R "$RUNNER_USER:$RUNNER_USER" "$RUNNER_DIR"

echo "== registration ($RUNNER_NAME, labels $LABELS)"
cd "$RUNNER_DIR"
if ! sudo test -f .runner; then
  token=$(gh api -X POST "repos/$REPO/actions/runners/registration-token" --jq .token)
  sudo -u "$RUNNER_USER" -H ./config.sh --unattended --url "https://github.com/$REPO" --token "$token" \
    --name "$RUNNER_NAME" --labels "$LABELS" --work _work
  unset token
fi
if ! sudo grep -q '^ACTIONS_RUNNER_HOOK_JOB_STARTED=' .env 2>/dev/null; then
  echo "ACTIONS_RUNNER_HOOK_JOB_STARTED=$HOOK" | sudo -u "$RUNNER_USER" tee -a .env >/dev/null
fi

echo "== service $UNIT"
systemctl list-unit-files "$UNIT" --no-legend | grep -q . || sudo ./svc.sh install "$RUNNER_USER"
sudo mkdir -p "/etc/systemd/system/$UNIT.d"
printf '[Service]\nSlice=github-runners.slice\n' | sudo tee "/etc/systemd/system/$UNIT.d/slice.conf" >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable "$UNIT" >/dev/null 2>&1 || true
sudo systemctl restart "$UNIT"

echo "== file access of $RUNNER_USER (ACLs)"
setfacl -m "u:$RUNNER_USER:x" "$STATE_DIR" "$STATE_DIR/backups"
setfacl -m "u:$RUNNER_USER:r" "$STATE_DIR/.env"
mkdir -p "$STATE_DIR/backups/pre-deploy"
chmod 770 "$STATE_DIR/backups/pre-deploy"
# Default ACL without group/other: dumps created by the runner are private (umask does not apply under ACLs).
setfacl -m "u:$RUNNER_USER:rwx" -m "d:u:$RUNNER_USER:rw" -m "d:u:$ME:rwx" -m d:g::- -m d:o::- "$STATE_DIR/backups/pre-deploy"
sudo -u "$RUNNER_USER" test -r "$STATE_DIR/.env" && echo ".env readable by $RUNNER_USER"
sudo -u "$RUNNER_USER" docker info >/dev/null && echo "docker usable by $RUNNER_USER"

echo "== waiting for GitHub to show $RUNNER_NAME online"
for _ in $(seq 1 30); do
  status=$(gh api "repos/$REPO/actions/runners" --jq ".runners[] | select(.name==\"$RUNNER_NAME\") | .status")
  [ "$status" = online ] && break
  sleep 2
done
gh api "repos/$REPO/actions/runners" --jq '.runners[] | "\(.name)\t\(.status)\t\([.labels[].name]|join(","))"'
[ "$status" = online ] || { echo "runner not online yet: journalctl -u $UNIT" >&2; exit 1; }
echo "done: $RUNNER_NAME is online"
