# Contributing

## Commit messages

Commits follow [Conventional Commits 1.0](https://www.conventionalcommits.org/en/v1.0.0/), in English:

```
<type>(<scope>)!: <subject>

<body>

<footer>
```

- **type** (required): `feat`, `fix`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `perf`, `revert`.
- **scope** (optional): `api`, `admin`, `mobile`, `contract`, `deploy`, `repo`. Leave it out when the change
  spans several areas or none fits.
- **`!`** after the type/scope, plus a `BREAKING CHANGE: <what to do>` footer, when operators or clients must act.
- **subject**: imperative mood (`add`, not `added`, `adding` or `adds`), lower case first letter, no trailing
  period. The whole header is at most 72 characters.
- **body** (optional): why the change was made, wrapped at 100 characters, after a blank line.

Examples:

```
feat(api): add endpoint to close a time entry
fix(mobile): keep queued entries when the refresh fails
build(repo): enforce conventional commits with commitlint
feat(contract)!: rename device id field

BREAKING CHANGE: clients must send `deviceId` instead of `device_id`.
```

### How it is enforced

- A `commit-msg` git hook ([husky](https://typicode.github.io/husky/)) runs commitlint on every commit. It is
  installed by the root `prepare` script, so a plain `pnpm install` sets it up.
- The `commitlint` GitHub Actions workflow lints every commit of a pull request.
- Rules live in `commitlint.config.mjs`. The imperative check is a heuristic on the first word of the subject; a
  valid verb it rejects goes in `IMPERATIVE_EXCEPTIONS` there.
- To check a message by hand: `echo "feat(api): add x" | pnpm commitlint`.

## Atomic commits in a logical sequence

Each commit is one logical change, and the commits of a branch are ordered so that:

- **each one builds and passes the tests on its own**: `pnpm turbo run typecheck lint test build` is green at
  every commit, not just at the tip of the branch;
- **each one can be reverted with `git revert`** without breaking the others: nothing earlier depends on
  something introduced later. Put the contract before its consumers and a migration together with the code that
  needs it;
- unrelated changes (a formatting pass, a dependency bump, a refactor) go in their own commits, not mixed into a
  feature.

Rewrite local, unpushed commits (`git commit --amend`, `git rebase -i`) until the sequence reads like this.
Never rewrite commits that are already pushed to a shared branch.
