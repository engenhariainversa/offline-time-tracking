# Decisions — 2026-12-18 conventional commits

## 2026-12-18 — Adopt Conventional Commits and enforce them with commitlint

- **commitlint with `@commitlint/config-conventional`, enforced by a husky `commit-msg` hook and a PR workflow.**
  The hook gives feedback before the commit exists; the workflow catches commits made with `--no-verify` or
  outside a checkout with the hook. Only the PR's own commits are linted (`base..head`), so the history already
  on `main` is not affected.
- **Imperative subject checked by a small local plugin rule, not a dependency.** commitlint has no built-in
  imperative rule; a first-word heuristic (`-ed`, `-ing`, third person `-s`) with an exception list is enough and
  adds nothing to install.
- **Scope `repo` added to the list** for changes to the monorepo tooling itself (root config, hooks, CI).
- **The CI job installs root dependencies only** (`--filter offline-time-tracking`) so it does not pull the
  mobile and web apps just to lint messages.
