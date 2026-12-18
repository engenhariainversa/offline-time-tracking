#!/usr/bin/env bash
# Job-started hook of the self-hosted production runner (ACTIONS_RUNNER_HOOK_JOB_STARTED in the runner's .env).
# It runs before any step of every job the runner picks up; a non-zero exit fails the job before checkout.
#
# Why: the repository is public. A pull request from a fork can ADD or EDIT a workflow and point it at this
# runner's labels; the `if:` guards in deploy.yml do not apply to someone else's workflow file. This hook is
# outside the repo's control: only code already on main (push or manual dispatch) may run here.
#
# Installed root-owned (not writable by the runner user): see README, "Continuous deployment".
set -u
repo_ok="engenhariainversa/offline-time-tracking"
reject() {
  echo "::error::this runner only runs push/workflow_dispatch on main of $repo_ok; refused: $1"
  exit 1
}
[ "${GITHUB_REPOSITORY:-}" = "$repo_ok" ] || reject "repository '${GITHUB_REPOSITORY:-?}'"
case "${GITHUB_EVENT_NAME:-}" in
  push | workflow_dispatch) ;;
  *) reject "event '${GITHUB_EVENT_NAME:-?}'" ;;
esac
[ "${GITHUB_REF:-}" = "refs/heads/main" ] || reject "ref '${GITHUB_REF:-?}'"
# The workflow file itself must come from main (GITHUB_WORKFLOW_REF = owner/repo/path@ref).
case "${GITHUB_WORKFLOW_REF:-}" in
  "$repo_ok/.github/workflows/"*"@refs/heads/main") ;;
  *) reject "workflow '${GITHUB_WORKFLOW_REF:-?}'" ;;
esac
echo "job allowed: $GITHUB_EVENT_NAME on $GITHUB_REF (${GITHUB_WORKFLOW_REF##*/})"
