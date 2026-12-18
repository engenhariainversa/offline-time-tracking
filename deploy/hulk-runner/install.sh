#!/bin/bash
# Installs (or refreshes) the GitHub Actions runner that publishes OTT's OTA updates and builds the store binaries,
# on hulk (the macOS build machine). Idempotent: run it again after changing job-started.sh or allowed-workflows.
#
#   bash deploy/hulk-runner/install.sh
#
# What it does, and why (docs/decisions/2026-12-18-mobile-cd.md):
# 1. Org runner group "ott-mobile": only this repository, and only the workflow files in allowed-workflows at
#    refs/heads/main. The repository is public; the group keeps a pull request (or a fork) that edits a workflow to
#    target these labels from ever getting the runner.
# 2. Runner "hulk-ott-mobile" registered at the org, in that group, labels ott,hulk,mobile (plus the automatic
#    self-hosted, macOS, ARM64). The registration token comes from `gh` and goes straight to config.sh, unprinted.
# 3. A COPY of job-started.sh and allowed-workflows outside the checkout, wired as ACTIONS_RUNNER_HOOK_JOB_STARTED:
#    the second, local check (same repository, push/workflow_dispatch only, allowed workflow on main).
# 4. Service: `svc.sh install` on macOS is a LaunchAgent of this user (no sudo), started at login. The user's login
#    Keychain (OTA token) and ~/.config/offline-time-tracking (release credentials) stay where they are.
#
# GitHub refuses a group workflow that does not exist yet at its ref: right after merging a new workflow file, run
# this again. GROUP_ALLOW_FILE (default: allowed-workflows) overrides the group's list only, e.g. to try the runner
# from a branch before the workflows reach main; the hook always gets allowed-workflows.
#
# Needs: gh logged in with admin:org on the engenhariainversa org.
set -euo pipefail

ORG="engenhariainversa"
REPO="offline-time-tracking"
GROUP="ott-mobile"
NAME="hulk-ott-mobile"
LABELS="ott,hulk,mobile"
RUNNER_DIR="${RUNNER_DIR:-$HOME/actions-runner-ott-mobile}"
HERE="$(cd "$(dirname "$0")" && pwd)"

[ "$(uname -s)" = Darwin ] || { echo "this runner lives on hulk (macOS)" >&2; exit 2; }

# --- 1. runner group ------------------------------------------------------------------------------------------------
repo_id=$(gh api "repos/$ORG/$REPO" --jq .id)
workflows=()
while IFS= read -r line; do
  case "$line" in '' | \#*) continue ;; esac
  # GitHub refuses a group workflow that does not exist at its ref (e.g. before the PR that adds it is merged).
  file="${line#*/*/}" file="${file%@*}" branch="${line##*@refs/heads/}"
  if gh api "repos/$ORG/$REPO/contents/$file?ref=$branch" --silent 2> /dev/null; then
    workflows+=("$line")
  else
    echo "warning: $file is not on $branch yet; run this script again once it is"
  fi
done < "${GROUP_ALLOW_FILE:-$HERE/allowed-workflows}"
group_id=$(gh api "orgs/$ORG/actions/runner-groups" --paginate --jq ".runner_groups[] | select(.name == \"$GROUP\") | .id")
if [ ${#workflows[@]} -eq 0 ] && [ -z "$group_id" ]; then
  echo "none of the allowed workflows is on main yet: merge the mobile CD pull request first" >&2
  exit 1
fi
group_body() {
  jq -n --arg name "$GROUP" --argjson repo "$repo_id" '$ARGS.positional as $w | {
    name: $name, visibility: "selected", selected_repository_ids: [$repo],
    allows_public_repositories: true, restricted_to_workflows: true, selected_workflows: $w }' \
    --args "${workflows[@]}"
}
if [ -z "$group_id" ]; then
  group_id=$(group_body | gh api -X POST "orgs/$ORG/actions/runner-groups" --input - --jq .id)
  echo "created runner group $GROUP ($group_id)"
elif [ ${#workflows[@]} -eq 0 ]; then
  echo "warning: runner group $GROUP left as it is (its workflows are not on main yet)"
else
  group_body | jq 'del(.selected_repository_ids)' | gh api -X PATCH "orgs/$ORG/actions/runner-groups/$group_id" --input - > /dev/null
  gh api -X PUT "orgs/$ORG/actions/runner-groups/$group_id/repositories" -F "selected_repository_ids[]=$repo_id" > /dev/null
  echo "updated runner group $GROUP ($group_id)"
fi

# --- 2. download and register ---------------------------------------------------------------------------------------
if [ ! -f "$RUNNER_DIR/.runner" ]; then
  # Same version as the runners already on this machine (they self-update), else the latest release.
  version=""
  for other in "$HOME"/actions-runner-*/; do
    [ -x "$other/config.sh" ] && version=$("$other/config.sh" --version 2>/dev/null) && break
  done
  [ -n "$version" ] || version=$(gh api repos/actions/runner/releases/latest --jq '.tag_name | ltrimstr("v")')
  arch=$(uname -m | sed 's/x86_64/x64/')
  mkdir -p "$RUNNER_DIR"
  cd "$RUNNER_DIR"
  curl -fsSL -o runner.tar.gz \
    "https://github.com/actions/runner/releases/download/v$version/actions-runner-osx-$arch-$version.tar.gz"
  tar xzf runner.tar.gz && rm runner.tar.gz
  ./config.sh --unattended --url "https://github.com/$ORG" \
    --token "$(gh api -X POST "orgs/$ORG/actions/runners/registration-token" --jq .token)" \
    --runnergroup "$GROUP" --name "$NAME" --labels "$LABELS" --work _work
else
  echo "runner already configured in $RUNNER_DIR"
fi
cd "$RUNNER_DIR"

# --- 3. job guard (a copy: the checkout under _work is the repository's code) ---------------------------------------
mkdir -p hooks
install -m 755 "$HERE/job-started.sh" hooks/job-started.sh
install -m 644 "$HERE/allowed-workflows" hooks/allowed-workflows
touch .env
grep -v '^ACTIONS_RUNNER_HOOK_JOB_STARTED=' .env > .env.tmp || true
echo "ACTIONS_RUNNER_HOOK_JOB_STARTED=$RUNNER_DIR/hooks/job-started.sh" >> .env.tmp
mv .env.tmp .env

# --- 4. service (LaunchAgent, no sudo) ------------------------------------------------------------------------------
svc_status=$(./svc.sh status 2>&1 || true)
if grep -q 'not installed' <<< "$svc_status"; then
  ./svc.sh install
fi
./svc.sh stop > /dev/null 2>&1 || true
./svc.sh start
sleep 5
gh api "orgs/$ORG/actions/runners" --jq ".runners[] | select(.name == \"$NAME\") | [.name, .status, ([.labels[].name] | join(\",\"))] | @tsv"
