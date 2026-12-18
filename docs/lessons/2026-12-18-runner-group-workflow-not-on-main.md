# A runner group or a workflow_dispatch refuses a workflow that is not on main yet

- **Symptom:** `gh: Workflow "<org>/<repo>/.github/workflows/mobile-ota.yml@refs/heads/main" does not exist at the
ref "refs/heads/main". (HTTP 400)` when creating or updating an org runner group with `restricted_to_workflows`;
  `HTTP 404: workflow mobile-runner-check.yml not found on the default branch` from `gh workflow run --ref <branch>`.
- **Cause:** GitHub checks each `selected_workflows` entry against the file at its ref, and `workflow_dispatch` only
  knows workflows present on the default branch. A PR that adds the workflows cannot set the group to them, or
  dispatch them, before it is merged.
- **Fix:** `deploy/hulk-runner/install.sh` keeps only the workflows that already exist at their ref (contents API)
  and warns about the rest; run it again after the merge.
- **How to avoid:** expect one post-merge step for any new workflow that targets the restricted runner group. To try
  a runner before the merge, the workflow needs a `push` trigger on a branch, not `workflow_dispatch`.
- **Evidence:** fixed · mobile CD · PR #9.
