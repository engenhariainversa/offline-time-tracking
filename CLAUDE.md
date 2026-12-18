# CLAUDE.md

Instructions for Claude Code in this repository. Lessons in `docs/lessons/`, decisions in `docs/decisions/`.
Everything in English: code, comments, docs, commit messages, UI strings.

## Before anything

- Before debugging an error, search `docs/lessons/` (`grep -ril "<part of the error>" docs/lessons`). Solved an
  error that was not obvious: add a lesson, one file per lesson, format in `docs/lessons/README.md`.
- Technical or product decision taken on the way: record it in `docs/decisions/<CARD>-<slug>.md` (format in
  `docs/decisions/README.md`).

## Process

- Go on alone from spec → plan → PR. Stop only for a **new product decision** or a **real blocker**
  (a credential only the owner has, an irreversible action). Technical doubt: pick the simplest option aligned
  with the repo, record it in `docs/decisions/`, move on.
- Use what the machine already has (`gh` authenticated, installed CLIs) before asking.

## Stack and architecture (do not change without a decision record)

- Monorepo: pnpm workspaces + Turborepo. `apps/api` (NestJS, :4050), `apps/admin` (Next.js, :4051),
  `apps/mobile` (Expo / React Native), `packages/api-contract` (zod contract), `packages/tsconfig`,
  `packages/eslint-config`.
- **API: no ORM of any kind.** `pg` with plain parameterized SQL in `*.repository.ts`, one module per domain.
- **API contract first:** every request/response shape lives in `@repo/api-contract`. Change it there, then
  `pnpm --filter @repo/api-contract build` and typecheck every consumer (`pnpm turbo run typecheck`).
- Errors leave the API as `{ code, error }` (`ApiException` + `HttpExceptionFilter`).
- **Mobile is MVVM per feature:** `src/features/<feature>/{model,viewmodel,view}`, thin routes in `app/`.
  Views never call the API; models/viewmodels/services never import `react-native` or `expo-router` (the Jest
  `logic` project fails if they do). State only in zustand; persistence in MMKV (`persist`), except the time-entry queue and sync
  batches, which live in expo-sqlite (`src/services/database`, `docs/decisions/2026-12-18-stage-2-time-entries.md`);
  secrets only in the vault (SecureStore). Styling only with NativeWind classes and `app-*` tokens.
- The mobile app is **offline-first**: what the screens show comes from MMKV; network calls only refresh it.

## Local development

- Before any `docker`/`docker compose`, run `docker info > /dev/null 2>&1`. Daemon down: say so and stop.
- `docker compose -f docker-compose.dev.yml up -d db` for Postgres; apps with `pnpm --filter <app> dev`.
- `docker compose up` without `-f` is the **production** stack: it refuses to start without secrets.
- Per-package commands always with `pnpm --filter <name> <script>` from the root.
- New env var: add it to `.env.example` (with a comment) in the same PR; if required in production, also to
  `docker-compose.yml` with `${VAR:?VAR is required}`.
- Format with the repo config (`pnpm format`); lint with `@repo/eslint-config`.

## Database and migrations

- Every schema change is a new file from `pnpm --filter api db:migrate:new --name <snake_case>`; never a name
  or timestamp typed by hand.
- Never edit or rename a migration already on `main` (the runner checks checksums and fails). Migrations are
  additive (expand/contract): new columns nullable or with a default; removals in a later PR.
- In production migrations run as a deploy step in a one-off container, before services are recreated.
  The API never migrates on boot.
- Seeds: `db:seed` (production, runs on every deploy) holds only what production needs; demo data lives in
  `db:seed:dev`, which the deploy never runs. **No seed creates an admin**: the first admin comes from `/setup`
  in the admin panel with the `SETUP_TOKEN` (printed in the API log when unset), in dev and in production.

## Build and tests

- `pnpm turbo run typecheck lint test build` must be green before a PR.
- API integration tests need the dev Postgres (`DATABASE_URL_TEST`, the `ott_test` database).
- Runtime imports go in `dependencies` of the package that imports them (strict pnpm). The production images
  are the real check: `docker build --target api .` / `--target admin .`.
- Do not enable TypeScript `incremental` in packages whose build deletes the output folder
  (`docs/lessons/2026-12-18-nest-build-emits-only-dts.md`).
- RNTL 14: `await` every `render`/`fireEvent`; zustand selectors returning new objects need `useShallow`.

## Git

- Commit messages and PR titles/bodies in English. Never commit `.env` files (only `.env.example`).
- Commits follow [Conventional Commits 1.0](https://www.conventionalcommits.org/en/v1.0.0/):
  `<type>(<scope>)!: <subject>`. Types: `feat`, `fix`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `perf`.
  Optional scope: `api`, `admin`, `mobile`, `contract`, `deploy`. `!` (plus a `BREAKING CHANGE:` footer) when
  operators or clients must act. Subject in the imperative, no trailing period, ~72 chars max.
- Commits are atomic and in a logical order: each one builds and passes `pnpm turbo run typecheck lint test build`
  on its own and can be undone with `git revert` without breaking the others (contract before its consumers,
  migrations with the code that needs them). Rewrite local, unpushed commits to get there; never rewrite pushed ones.
- Branch from `origin/main` (`git fetch` first), not from a possibly stale local `main`.
