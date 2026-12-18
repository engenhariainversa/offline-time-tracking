# Decisions — first admin (`/setup`) and seed split

## 2026-12-18 — First-admin setup flow, production/dev seeds

Base: deploy-kit 1.10.0, `nestjs-api-baseline` (`references/auth.md`, "Primeiro acesso", password variant),
`spa-app-shell` (`assets/admin/`), `monorepo-setup` (seeds). Where OTT differs, the reason is below.

- **Replaces stage 1, "Seed is idempotent and safe in production".** No seed creates an admin any more, in dev
  or in production. `db:seed` is the production seed (runs on every deploy, holds only what production needs:
  nothing yet). Demo data (company, 3 support points, 11 employees) moved to `db:seed:dev`, which the deploy
  never runs and which refuses `NODE_ENV=production`. `SEED_ADMIN_*` are gone.
- **Password variant of `/setup`.** OTT admins sign in with email + password (stage 1), not Google. The form
  asks for the password twice; the rule is ≥ 12 characters, ≤ 72 bytes (bcrypt ignores the rest), a short list
  of common long passwords and passwords containing the email refused (`WEAK_PASSWORD`), bcrypt cost 12 as in
  the login. The email code after the password (skill's MFA) is **not** implemented: OTT has no mail
  infrastructure yet. It belongs to a later card together with the mailer.
- **One population, so no `staff_*` tables.** OTT only has `admin_users` (the phones use device tokens, not
  user accounts), so the mark is `admin_setup` instead of `StaffSetup`. The allowlist keeps the skill's name,
  `STAFF_BOOTSTRAP_EMAILS`, so deploy runbooks stay the same across projects.
- **The first admin needs a company.** `admin_users.company_id` is required. `/setup` joins the existing company
  (the oldest, if somehow there are several) or, with none, creates the one named in the form.
  `GET /setup/status` returns `needsCompany` besides `required`, so the form only asks for the company name when
  needed. Additive to the skill's `{ required }`; the gate only reads `required`.
- **No audit table yet.** The `admin_setup` row keeps who (id and email), from where (IP), when and the token
  source (`env`/`generated`, never the token). The API logs one line on success. A general admin audit log
  comes with the first feature that needs it.
- **Rate limit without `@nestjs/throttler`.** OTT has no global throttler; `/setup` uses the skill's in-memory
  `RateLimiter` twice: 5/min per IP and 30 per 15 min globally. Single process (one API container today).
- **Client IP via Express `trust proxy` (`TRUST_PROXY`), not `INTERNAL_PROXY_SECRET` + `x-client-ip`.** In
  production every request reaches the API through exactly one hop: nginx (which sets `X-Forwarded-For` from
  `CF-Connecting-IP`) or the admin server (whose server action forwards the `X-Real-IP` nginx gave it). So
  `TRUST_PROXY=1` in `docker-compose.yml`, `0` in dev. Known limit: a container on the shared `proxy` network
  could reach the API directly and forge `X-Forwarded-For` to dodge the per-IP limit; the global ceiling and
  the 256-bit token still hold. Revisit with the shared-secret header if the API gets more public endpoints.
- **Errors stay in OTT's `{ code, error }` shape.** Validation is `400 BAD_REQUEST` with the field in the
  message (the skill uses `VALIDATION_FAILED` + `field`). New codes: `SETUP_TOKEN_INVALID` (401),
  `SETUP_EMAIL_NOT_ALLOWED` (403), `SETUP_CLOSED` (410), `WEAK_PASSWORD` (400), `RATE_LIMITED` (429, wait time
  in the message, no `Retry-After` header).
- **Setup gate copied into `apps/admin/src/lib/setup-gate.ts`, run from `src/proxy.ts`.** OTT has no
  `@repo/session` (one web app). Next 16 renamed `middleware.ts` to `proxy.ts`. Session checks stay in the
  pages as in stage 1.
- **Gate caches only "done" (`pendingTtlMs: 0`), not "required" for 5 s as in the skill.** With the 5 s cache
  the login right after setup bounced back to `/setup`
  (`docs/lessons/2026-12-18-setup-gate-pending-cache-bounces-login.md`).
- **The setup action returns `redirectTo` and the form navigates, instead of `redirect()` in the action.** The
  action's redirect lost `?setup=ok` (`docs/lessons/2026-12-18-server-action-redirect-loses-query.md`).
- **`SETUP_TOKEN` is optional in `docker-compose.yml` (`${SETUP_TOKEN:-}`), recommended in the server `.env`.**
  OTT has no `ensure-env.sh` or CI deploy yet; empty means the token is generated at boot and printed once in
  the API log, as the skill allows. Required in practice once there is more than one API replica.
- **The migration does not backfill `admin_setup` for databases that already have admins.** Setup is closed for
  them anyway (`admin_users` not empty). Not backfilling lets production drop its seeded admin and go through
  `/setup` once; backfilling would have closed it for good.
- **`seed.dev.ts` is compiled into the API image** (`nest build` takes all of `src/`). It refuses
  `NODE_ENV=production`, and the deploy never calls it.
- **The mobile mock API keeps `admin@ott.local` / `admin123`.** That is in-memory test data of the mock
  transport, not a database seed; with `EXPO_PUBLIC_API_MODE=http` the admin is the one created at `/setup`.
