# Decisions — CI/CD and database backups

## 2026-12-18 — CI on pull requests, deploy from main on jarvis, daily backups

- **API and admin deploy on every push to main (every merged PR) and by manual dispatch.** Owner's rule
  ("api e admin sempre que tiver merge"). The tag-based variant of the `github-selfhosted-deploy` skill was not
  used. Mobile workflows are out of scope (they run on another machine).
- **CI runs on GitHub-hosted `ubuntu-latest`; only the deploy uses the self-hosted runner on jarvis.** The repo is
  public: hosted minutes are free, and pull request code never reaches the production machine. This differs from
  the skill's self-hosted CI pool on purpose.
- **Images are tagged with the 7-char commit sha (`ott-api:<sha>`, `ott-admin:<sha>`); the rollback target is the
  sha the containers are running, not a `:previous` tag.** The compose file already tagged images by `GIT_SHA`,
  and `/health` reports it, so rolling back is `GIT_SHA=<old> up --no-build --no-deps`. The 5 newest tags of each
  image are kept.
- **The self-hosted runner refuses, in a root-owned job-started hook, every job that is not push/workflow_dispatch
  on main.** Workflow `if:` guards and the `production` environment only protect our own workflow file; a fork
  pull request can add a workflow targeting the runner's labels. Org runner groups restricted to one workflow
  would also work but need org admin (`admin:org`), which the agent's token does not have.
- **The runner runs as a dedicated system user `ott-deploy`, not the operator account the other runners on jarvis
  use.** Least privilege asked by the owner: no access to the operator's home (gh token, SSH keys, other projects'
  `.env`). It is in the `docker` group, which is root-equivalent; the job hook is what keeps foreign code out.
- **The production `.env` stays hand-managed and read-only for the runner (`deploy/check-env.sh` only checks
  names).** It already exists with real secrets; the skill's `ensure-env.sh` (which generates and appends) would
  require write access for little gain on a single, existing server.
- **The deploy warns instead of installing a changed nginx vhost.** Writing to the shared proxy `conf.d` would let
  the runner change every other site on the machine; vhost changes are rare and installed by the operator with
  `deploy/install-vhost.sh`.
- **Daily backup is a systemd user timer of the operator account (03:15, 14 days, at least 7 kept), plus a dump
  before every deploy (last 10).** Same pattern as the other databases on jarvis (user timer, `pg_dump -Fc`
  inside the container, `pg_restore --list` check). The script is copied to `/mnt/hd2tb/ott-prod/bin/` so the
  timer never depends on a checkout. Off-machine copies are not done yet.
- **Repository settings (authorized by the owner): fork pull request workflows need approval for all outside
  contributors; `main` is protected (no force pushes, no deletions, no required reviews, admins may bypass in an
  emergency).** Required status checks are staged: `commitlint` now; the `ci.yml` checks (`typecheck, lint, test,
build`, `docker images (api)`, `docker images (admin)`) are added right after this PR merges, because requiring
  checks that only exist on this branch would block every other pull request until then.
- **The runner is registered by a script the owner runs (`deploy/runner/register-runner.sh`).** Registering a
  service needs sudo, which the agent does not have; one idempotent script is safer to run than a pasted block.
