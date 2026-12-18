# API tests fail at random when two worktrees run them at once

- **Symptom:** `pnpm --filter api test` fails with a different set each run on code that does not touch the API:
  `expected 201 "Created", got 410 "Gone"`, `expected [ 201, 500, 500, 500, 500 ] to deeply equal [ 201, 410, 410,
410, 410 ]`, `expected 'Engenharia Inversa Field Services' to be 'Acme Field Services'`, `Test timed out in 5000ms`.
- **Cause:** every worktree's `DATABASE_URL_TEST` points at the same `ott_test` database, and `resetDatabase()`
  (`apps/api/test/helpers.ts`) runs `DROP SCHEMA public CASCADE` before each test file. Two agents running the
  suite at the same time wipe and fill each other's schema. `pg_stat_activity` shows the extra connections on
  `ott_test`, and `pgrep -fl vitest` shows the other run.
- **Fix:** run the suite against a throwaway database in the same container:
  `docker exec ott-dev-db-1 psql -U <user> -d postgres -c "create database ott_test_<branch>"`, run the tests with
  `DATABASE_URL_TEST=.../ott_test_<branch>`, then drop it. Migrations create the schema, so an empty database is
  enough.
- **How to avoid:** when agents work in parallel worktrees, give each one its own test database. Before blaming the
  change, check `pgrep -fl vitest` for a run that is not yours.
- **Evidence:** confirmed · feat/mobile-firebase-config: 42/42 API tests green on an isolated database, while the
  shared `ott_test` failed in three straight runs.
