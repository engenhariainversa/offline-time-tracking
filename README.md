# Offline Time Tracking (OTT)

A time clock for support points with no internet. A phone stays at a support point: an admin links it to
that point once, the phone downloads the point's employees, and from then on it works offline. Later stages
add offline clock-in/out and syncing the records to the server.

**Stage 1 (this repo today):** monorepo, API with schema/migrations/seed and admin auth, device assignment,
employee download to the phone (stored in MMKV), and a read-only admin panel.

```
apps/
  api/      NestJS REST API, PostgreSQL via `pg` + plain SQL (no ORM)            :4050
  admin/    Next.js admin panel (Tailwind), talks to the API server-side          :4051
  mobile/   Expo / React Native, MVVM, NativeWind, Zustand + MMKV (offline-first)
packages/
  api-contract/   zod schemas shared by api, admin and mobile (@repo/api-contract)
  tsconfig/       shared tsconfig bases
  eslint-config/  shared ESLint flat configs (next, node)
docs/
  lessons/    one file per solved non-obvious error
  decisions/  architecture/product decisions
```

## Requirements

- Node 22.12+ (`.nvmrc`), pnpm 10 (`npm i -g pnpm@10`)
- Docker (Postgres for development, production images)
- Mobile: Xcode (iOS) and/or Android Studio; the app runs as an Expo **development build**, not Expo Go
  (MMKV is a native module)

## Run everything locally

```bash
pnpm install
cp .env.example .env                       # dev defaults, read by the API and the db scripts
cp apps/admin/.env.example apps/admin/.env.local
cp apps/mobile/.env.example apps/mobile/.env

pnpm db:up                                 # Postgres 16 on localhost:5433 (+ ott_test database)
pnpm --filter @repo/api-contract build     # shared contract (turbo does this automatically on dev/build)
pnpm db:migrate                            # apply apps/api/migrations/*.sql
pnpm db:seed                               # production seed (no reference data yet; never an admin)
pnpm db:seed:dev                           # demo data: company, 3 support points, 11 employees

pnpm --filter api dev                      # http://localhost:4050  (GET /health); prints SETUP_TOKEN=...
pnpm --filter admin dev                    # http://localhost:4051  → /setup on a database without admins
```

**First admin.** No seed creates an admin, in dev or in production. On a database without admins the panel
sends every page to `/setup`: enter the `SETUP_TOKEN` the API printed at startup (or the one in `.env`), your
name, email and a password (≥ 12 characters). The admin joins the existing company (the demo one in dev) or,
with no company yet, the one named in the form. After that `/setup` closes for good and you sign in at `/login`.

Alternatively `docker compose -f docker-compose.dev.yml up --build` runs Postgres **and** the API in Docker
(it builds the contract, migrates and runs both seeds on start, with hot reload of `apps/api/src`; the setup
token is in `docker compose -f docker-compose.dev.yml logs api | grep SETUP_TOKEN`).

### Mobile app

```bash
cd apps/mobile
pnpm exec expo run:ios        # or run:android: prebuild + install a development build (first time / native changes)
pnpm --filter mobile start    # Metro for later JS-only changes
```

- `EXPO_PUBLIC_API_MODE=mock` (or no `.env`) runs the whole app against an in-memory API: no backend needed.
  Mock admin (in-memory mock API only): `admin@ott.local` / `admin123`. In `http` mode use the admin created at
  `/setup`.
- `EXPO_PUBLIC_API_MODE=http` uses `EXPO_PUBLIC_API_URL`. The Android emulator reaches your machine at
  `http://10.0.2.2:4050`; a physical phone needs your machine's LAN IP (e.g. `http://192.168.0.10:4050`).
- After changing `EXPO_PUBLIC_*`, restart Metro with `--clear` (values are inlined into the bundle).
- Against production (no local backend): `EXPO_PUBLIC_API_MODE=http` and
  `EXPO_PUBLIC_API_URL=https://ott-api.soupedrogoiano.dev` in `apps/mobile/.env`. Signing in there uses real
  production data: only with a real admin account.

iOS Simulator, step by step (MMKV and SecureStore need a development build; Expo Go does not work):

```bash
cd apps/mobile
pnpm exec expo prebuild --platform ios --clean                 # generates ios/ (gitignored) + pod install
pnpm exec expo start --dev-client --clear                      # terminal 1: Metro
pnpm exec expo run:ios --device "iPhone 17 Pro" --no-bundler   # terminal 2: build, install, open
```

If the dev build opens on "Could not connect to the server", Metro was not running when it launched: start it
and tap Reload (`docs/lessons/2026-12-18-dev-build-opens-before-metro.md`).

Flow: admin signs in → picks the support point → the phone is assigned (device token saved in SecureStore) →
employees are downloaded to MMKV → employee list (search, pull to refresh, works offline). "Change support
point" forgets the assignment and returns to the admin login.

## Scripts (from the root)

| Command                                                     | What it does                                                            |
| ----------------------------------------------------------- | ----------------------------------------------------------------------- |
| `pnpm build` / `pnpm typecheck` / `pnpm lint` / `pnpm test` | turbo across all packages                                               |
| `pnpm --filter api test`                                    | API integration tests (real Postgres, `DATABASE_URL_TEST`)              |
| `pnpm --filter mobile test`                                 | Jest: `logic` (stores/models in plain Node) and `ui` (screens) projects |
| `pnpm --filter api db:migrate:new --name add_x`             | new timestamped SQL migration                                           |
| `pnpm db:migrate` / `pnpm db:seed`                          | apply migrations / production seed (idempotent, never an admin)         |
| `pnpm db:seed:dev`                                          | demo data (company, support points, employees); refuses production      |
| `pnpm format`                                               | Prettier with the repo config                                           |

## API (stage 1)

All bodies are JSON and match `@repo/api-contract`. Errors are `{ "code": "...", "error": "..." }`.

| Method & path                    | Auth   | Purpose                                                                        |
| -------------------------------- | ------ | ------------------------------------------------------------------------------ |
| `GET /health`                    | –      | liveness + database check                                                      |
| `POST /auth/login`               | –      | admin login → `{ accessToken, expiresIn, admin }`                              |
| `GET /auth/me`                   | admin  | admin + company                                                                |
| `GET /company`                   | admin  | the admin's company                                                            |
| `GET /support-points`            | admin  | support points with active employee counts                                     |
| `GET /employees?supportPointId=` | admin  | employees of the company (optional filter)                                     |
| `GET /devices`                   | admin  | assigned devices                                                               |
| `POST /devices`                  | admin  | assign this phone to a support point → `{ device, supportPoint, deviceToken }` |
| `GET /device/employees`          | device | the employees of the device's support point                                    |
| `GET /setup/status`              | –      | `{ required, needsCompany }`: first-admin setup pending?                       |
| `POST /setup`                    | token  | create the first admin (`SETUP_TOKEN`); `410 SETUP_CLOSED` once one exists     |

Device tokens do not expire; reassigning a device invalidates its previous token (`401 DEVICE_REVOKED`).

## Environment variables

Root `.env` (see `.env.example`; the API loads it outside production):

| Variable                                            | Used by     | Notes                                                                       |
| --------------------------------------------------- | ----------- | --------------------------------------------------------------------------- |
| `POSTGRES_DEV_PORT`                                 | dev compose | host port of dev Postgres (default 5433)                                    |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | compose     | database credentials                                                        |
| `DATABASE_URL`                                      | api         | `postgresql://user:pass@host:port/db`                                       |
| `DATABASE_URL_TEST`                                 | api tests   | wiped by the integration tests                                              |
| `JWT_SECRET`                                        | api         | ≥ 16 chars (≥ 32 in production): `openssl rand -hex 64`                     |
| `ADMIN_TOKEN_TTL`                                   | api         | admin session seconds (default 28800)                                       |
| `CORS_ORIGINS`                                      | api         | comma-separated browser origins (empty = none; the admin calls server-side) |
| `SETUP_TOKEN`                                       | api         | first-admin token (≥ 32 chars); empty = generated at boot, printed once     |
| `STAFF_BOOTSTRAP_EMAILS`                            | api         | optional allowlist (comma-separated) for the first admin's email            |
| `TRUST_PROXY`                                       | api         | proxy hops trusted for the client IP (0 dev, 1 production)                  |
| `GIT_SHA`                                           | api, images | version shown by `/health`                                                  |

`apps/admin/.env.local`: `API_URL` (server-side URL of the API).
`apps/mobile/.env`: `EXPO_PUBLIC_API_MODE` (`mock` | `http`), `EXPO_PUBLIC_API_URL`.

## Production (Docker)

`Dockerfile` has one target per app (`api`, `admin`); `docker-compose.yml` is the production stack (db + api +
admin, health checks on every service, `${VAR:?}` for required secrets); `docker-compose.prod.yml` is the
jarvis overlay (fixed names `ott-prod-*`, external `proxy` network, no host ports).

```bash
# on the server, with the .env OUTSIDE the checkout (jarvis: /mnt/hd2tb/ott-prod/.env, chmod 600)
export GIT_SHA=$(git rev-parse --short HEAD)       # image tag and version shown by /health
C="docker compose --env-file /mnt/hd2tb/ott-prod/.env -f docker-compose.yml -f docker-compose.prod.yml"
$C build
$C up -d --wait db
$C run --rm --no-deps api node dist/db/migrate.js      # every deploy, before recreating services
$C run --rm --no-deps api node dist/db/seed.js         # every deploy: production seed (never an admin)
$C up -d --wait
PROXY_DIR=/mnt/hd2tb/proxy bash deploy/install-vhost.sh deploy/nginx/ott.conf   # only reloads if changed
```

Postgres data lives in the named volume `ott-prod_pgdata`.

**First admin (new database).** No seed creates an admin. After the first deploy, open
`https://ott-admin.soupedrogoiano.dev/setup` and use the setup token:

```bash
grep '^SETUP_TOKEN=' /mnt/hd2tb/ott-prod/.env | cut -d= -f2-          # if set (recommended)
$C logs api 2>&1 | grep 'SETUP_TOKEN='                                 # otherwise: printed once at boot
curl -s https://ott-api.soupedrogoiano.dev/setup/status                # {"required":true,...} until it is used
```

Do it right after the deploy: while setup is pending, whoever has the token creates the admin. Afterwards
`POST /setup` answers `410 SETUP_CLOSED` for good. Reopening is an operator decision: delete the only row of
`admin_setup` (and make sure `admin_users` is empty) by hand.

### Deploy on jarvis (live since 2026-12-18)

| Host                                   | Container             | Cloudflare Access                         |
| -------------------------------------- | --------------------- | ----------------------------------------- |
| `https://ott-api.soupedrogoiano.dev`   | `ott-prod-api:4050`   | **none** (the phone calls it; keep it so) |
| `https://ott-admin.soupedrogoiano.dev` | `ott-prod-admin:4051` | none (app login only)                     |

Path: Cloudflare (TLS) → tunnel `jarvis` (remote ingress, both hosts → `http://proxy-nginx:80`) →
`proxy-nginx` → containers on the external `proxy` network. The nginx vhost is versioned in
`deploy/nginx/ott.conf` and installed with `deploy/install-vhost.sh` (`cmp` → `nginx -t` → reload, restores the
previous file if the test fails). DNS: proxied CNAMEs to the tunnel in the `soupedrogoiano.dev` zone.

Check: `curl https://ott-api.soupedrogoiano.dev/health` → `{"status":"ok","version":"<sha>"}`.

Not done yet:

1. Continuous deploy with a self-hosted runner (skill `github-selfhosted-deploy`) and database backups.
2. Mobile release builds with `EXPO_PUBLIC_API_URL=https://ott-api.soupedrogoiano.dev` (skill `mobile-release`).
