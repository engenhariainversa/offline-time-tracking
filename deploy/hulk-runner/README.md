# OTT mobile runner on hulk

GitHub Actions runner that publishes the mobile app's OTA updates and builds the store binaries
(`.github/workflows/mobile-*.yml`). It lives on hulk, the macOS build machine, next to the credentials. The API and
admin deploy runners are elsewhere (jarvis) and are not touched here.

| What        | Value                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------- |
| Name        | `hulk-ott-mobile`, registered at the `engenhariainversa` org                                |
| Labels      | `self-hosted`, `macOS`, `ARM64` (automatic) + `ott`, `hulk`, `mobile`                       |
| Group       | `ott-mobile`: only this repository, only the workflows in `allowed-workflows` on `main`     |
| Folder      | `~/actions-runner-ott-mobile` (work dir `_work`)                                            |
| Service     | LaunchAgent `actions.runner.engenhariainversa.hulk-ott-mobile` of the user (no sudo)        |
| Job guard   | `~/actions-runner-ott-mobile/hooks/job-started.sh` (`ACTIONS_RUNNER_HOOK_JOB_STARTED`)      |
| Credentials | `~/.config/offline-time-tracking/` and the login Keychain (apps/mobile/README.md)           |
| State       | `~/.local/state/offline-time-tracking/` (runtime of the last store build, last OTA publish) |

## Install or refresh

```bash
bash deploy/hulk-runner/install.sh
```

Idempotent and without sudo. Run it again after changing `job-started.sh` or `allowed-workflows`, and **once after
a new workflow file reaches `main`**: GitHub refuses a group workflow that does not exist yet at its ref, so before
that the script leaves the group as it is and says so. Needs `gh` with `admin:org` on the org.

From any folder on hulk, with the version on `main`:

````bash
tmp=$(mktemp -d) && gh repo clone engenhariainversa/offline-time-tracking "$tmp" -- --quiet --depth 1 \
  && bash "$tmp/deploy/hulk-runner/install.sh"; rm -rf "$tmp"
``` Status: `cd ~/actions-runner-ott-mobile && ./svc.sh status`; logs in `_diag/`.

## Security (the repository is public)

Anyone can open a pull request that edits a workflow to run on these labels, so the runner never trusts the
workflow file alone. Three independent layers:

1. **Triggers.** The mobile workflows only have `push` to `main` (OTA) and `workflow_dispatch`; never
   `pull_request` or `pull_request_target`. Each job also checks `github.repository` and `github.ref`.
2. **Org runner group `ott-mobile`.** Only this repository, and `restricted_to_workflows` to the exact files in
   `allowed-workflows` at `refs/heads/main`: a job from a pull request, a fork or another branch is never assigned.
3. **Job-started hook.** Runs on hulk before the first step of every job, from a copy outside the checkout (a pull
   request cannot change it); refuses anything that is not this repository, `push`/`workflow_dispatch`, an allowed
   workflow at `refs/heads/main` with the job on that same ref.

Plus: checkout with `persist-credentials: false` (no token left in `.git/config`), `permissions: contents: read`,
only `actions/checkout` pinned by SHA (no third-party actions), credentials read on hulk and never printed, binaries
kept on hulk (artifacts of a public repository are downloadable by anyone), environments `mobile-ota` and
`mobile-store` limited to `main`.

## Remove

```bash
cd ~/actions-runner-ott-mobile && ./svc.sh stop && ./svc.sh uninstall
./config.sh remove --token "$(gh api -X POST orgs/engenhariainversa/actions/runners/remove-token --jq .token)"
````
