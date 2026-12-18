# API integration tests fail at random when two worktrees share `ott_test`

- **Symptom:** `pnpm --filter api test` fails with a different set of tests on every run, on code identical to
  `main`: `expected 201 "Created", got 410 "Gone"`, `expected 200 "OK", got 401 "Unauthorized"`,
  `expected [ 201, 201, 410, 410, 410 ] to deeply equal [ 201, 410, 410, 410, 410 ]`, `Hook timed out in 30000ms`,
  `Test timed out in 5000ms`.
- **Cause:** another worktree of the repo was running `pnpm turbo run ... test` at the same time against the same
  dev Postgres and the same `DATABASE_URL_TEST` (`ott_test`). Each run wipes and seeds that database, so one run
  deletes or closes (setup mark) what the other just created. `fileParallelism: false` only serializes files
  within one run, not across processes.
- **Fix:** give the worktree its own test database: `CREATE DATABASE ott_test_<worktree>` in the dev container and
  point `DATABASE_URL_TEST` at it in that worktree's (uncommitted) `.env`. The tests then pass (42/42).
- **How to avoid:** when tests fail randomly on untouched code, check
  `select count(*) from pg_stat_activity where datname = 'ott_test'` and `ps aux | grep turbo` for other runs
  before debugging. Parallel worktrees: one test database each.
- **Evidence:** fixed · admin layout · same failures gone after switching the database.
