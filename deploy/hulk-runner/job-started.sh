#!/bin/bash
# Job-started hook of the OTT mobile runner on hulk (ACTIONS_RUNNER_HOOK_JOB_STARTED in the runner's .env).
# The runner runs it before the first step of every job; a non-zero exit fails the job before any code from the
# repository runs. install.sh installs a COPY outside the checkout, so a pull request cannot change it.
#
# The repository is public: anyone can open a pull request that edits a workflow to target this runner's labels.
# The org runner group (install.sh) already limits the runner to the allowed workflow files on main; this hook is the
# second, local check: same repository, push or workflow_dispatch only, and an allowed workflow file at
# refs/heads/main (GITHUB_WORKFLOW_REF, exact match against the allowlist next to this script).
set -uo pipefail

REPO="engenhariainversa/offline-time-tracking"
ALLOW_FILE="${OTT_RUNNER_ALLOW_FILE:-$(dirname "$0")/allowed-workflows}"

fail() {
  echo "::error::hulk runner guard refused this job: $1 (event=${GITHUB_EVENT_NAME:-?}, ref=${GITHUB_REF:-?}, workflow=${GITHUB_WORKFLOW_REF:-?})"
  exit 1
}

[ "${GITHUB_REPOSITORY:-}" = "$REPO" ] || fail "repository ${GITHUB_REPOSITORY:-?} is not $REPO"
case "${GITHUB_EVENT_NAME:-}" in
  push | workflow_dispatch) ;;
  *) fail "only push and workflow_dispatch run here" ;;
esac
[ -n "${GITHUB_WORKFLOW_REF:-}" ] || fail "GITHUB_WORKFLOW_REF is not set"
[ -f "$ALLOW_FILE" ] || fail "allowlist $ALLOW_FILE not found"
# Exact whole-line match: comment lines (#...) can never equal a workflow ref.
grep -qxF -- "$GITHUB_WORKFLOW_REF" "$ALLOW_FILE" || fail "workflow is not in the allowlist"
# The ref the job runs on must be the ref of the allowed workflow file (main).
[ "${GITHUB_REF:-}" = "${GITHUB_WORKFLOW_REF##*@}" ] || fail "job ref does not match the workflow ref"
# push/workflow_dispatch always come from the repository itself; the event payload must agree.
if [ -n "${GITHUB_EVENT_PATH:-}" ] && [ -f "$GITHUB_EVENT_PATH" ]; then
  event_repo=$(jq -r '.repository.full_name // empty' "$GITHUB_EVENT_PATH" 2>/dev/null)
  [ "$event_repo" = "$REPO" ] || fail "event repository ${event_repo:-?} is not $REPO"
fi
echo "hulk runner guard: ${GITHUB_EVENT_NAME} on ${GITHUB_WORKFLOW_REF} allowed"
