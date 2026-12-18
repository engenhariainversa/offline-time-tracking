# Stage 2 — Time entries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Employees punch a numeric code on the support point's phone, online or offline; entries reach the API in
idempotent batches; the admin manages support points, employees and devices and inspects every sync.

**Architecture:** Contract first (`@repo/api-contract`), one additive Postgres migration, then three parallel
tracks: API (NestJS + `pg`), admin (Next server components + Server Actions), mobile (Expo MVVM; the queue and
batches in expo-sqlite behind a `SqlDatabase` port, everything else unchanged).

**Tech Stack:** pnpm + Turborepo, NestJS 11, `pg`, zod 3, Next.js (App Router) + `@repo/ui`, Expo SDK 57 + RN 0.86,
zustand 5, MMKV, expo-secure-store, **expo-sqlite**, **expo-crypto**, vitest, Jest (two projects), RNTL 14,
Node 22 built-in `node:sqlite` for mobile repository tests.

**Spec:** [`docs/superpowers/specs/2026-12-18-stage-2-time-entries-design.md`](../specs/2026-12-18-stage-2-time-entries-design.md)
(read it first: every "why" is there).

## Global Constraints

- Everything in English: code, comments, UI strings, commits.
- **Decisions:** D1–D15 are decided: the recommended option of each (spec §12, Pedro on 2026-12-18). Don't reopen
  them. If Pedro revisits one, the matching row of spec §13 says which tasks change.
- API: no ORM; `pg` with parameterized SQL in `*.repository.ts`; errors as `ApiException` → `{ code, error }`.
- Contract first: change `packages/api-contract/src/index.ts`, `pnpm --filter @repo/api-contract build`, then
  `pnpm turbo run typecheck`.
- Migrations only from `pnpm --filter api db:migrate:new --name <snake_case>`; never edit a migration on `main`.
- Mobile MVVM: views never call the API; models/viewmodels/services never import `react-native` or `expo-router`.
  State in zustand; MMKV for state/config/employees; **expo-sqlite only for `time_entries` and `sync_batches`**;
  secrets only in the vault. Styling only NativeWind classes with `app-*` tokens.
- Admin pages: `<PageBar>` + `pageMetadata`, no `<h1>` in content (the audit test enforces it).
- RNTL 14: `await` every `render`/`fireEvent`; zustand selectors returning new objects use `useShallow`.
- Every commit passes `pnpm turbo run typecheck lint test build` and is revertible on its own; Conventional Commits
  (`feat(api): …`), subject ≤ 72 chars, imperative.
- Each track: its own worktree from `origin/main`, its own branch, **its own test database**
  (`CREATE DATABASE ott_test_<track>`; `DATABASE_URL_TEST` in the worktree's uncommitted `.env`).
- Before any `docker` command: `docker info > /dev/null 2>&1`; daemon down → say so and stop.
- Fixed values: code `0..9999`; pairing code 8 chars, alphabet `0123456789ABCDEFGHJKMNPQRSTVWXYZ`, shown as
  `XXXX-XXXX`, valid 15 min; batch ≤ 200 entries; repeat window 60 s; undo window 10 s; backoff
  `min(15 min, 5 s × 2^(n−1)) ± 20 %`; periodic sync 5 min; employee refresh 30 min; skew flag threshold 5 min;
  rewind threshold 1 min; phone retention 30 days; default time zone `America/Sao_Paulo`.

## Tracks and order

Track 0 (shared contract and schema) runs first and alone. Once it is merged, three agents start A, B and C at the
same time, each in its own worktree.

| Track                      | Section of this file                   | Branch                     | Starts            | Merges                             |
| -------------------------- | -------------------------------------- | -------------------------- | ----------------- | ---------------------------------- |
| 0 Shared contract + schema | "Track 0 — Foundation" (Tasks 0.1–0.4) | `feat/stage-2-foundation`  | now               | first                              |
| A API                      | "Track A — API" (Tasks A1–A6)          | `feat/api-time-entries`    | after 0 is merged | second                             |
| B Admin                    | "Track B — Admin" (Tasks B1–B6)        | `feat/admin-time-entries`  | after 0 is merged | after A                            |
| C Mobile                   | "Track C — Mobile" (Tasks C1–C9)       | `feat/mobile-time-entries` | after 0 is merged | after A; released by a store build |

Merge order matters because API and admin deploy on every merge to `main`: an admin page or a phone calling a route
that does not exist yet would break in production. B and C can open their PRs early. They merge after A.

## Parallel work and file ownership

Each track writes **only** the paths it owns. Everything else is read-only for it. With this split, the three
branches touch disjoint files and merge without conflicts.

| Path                                                                                               | Owner                                                 | Others                                                                                                                            |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `packages/api-contract/**`                                                                         | **Track 0**                                           | read-only for A, B, C. A needed contract change stops the track: open a small contract PR first, merge it, and rebase the tracks. |
| `apps/api/migrations/**`, `apps/api/src/db/**`                                                     | **Track 0**                                           | read-only. No other track adds a migration in stage 2.                                                                            |
| root `package.json` (`engines.node >= 22.13`), `docs/decisions/2026-12-18-stage-2-time-entries.md` | **Track 0**                                           | read-only                                                                                                                         |
| `apps/api/**` (everything else: `src/**`, `test/**`, `package.json`)                               | **Track A**                                           | read-only                                                                                                                         |
| `apps/admin/**`, `packages/ui/**`                                                                  | **Track B**                                           | read-only                                                                                                                         |
| `apps/mobile/**`                                                                                   | **Track C**                                           | read-only                                                                                                                         |
| `pnpm-lock.yaml`                                                                                   | **Track C** (adds `expo-sqlite`, `expo-crypto`)       | A and B add no dependencies. If one becomes unavoidable, rebase on `main` after C merges and run `pnpm install` before pushing.   |
| `docs/decisions/2026-12-18-stage-2-<track>.md`                                                     | each track its own file (`-api`, `-admin`, `-mobile`) | never edit another track's file                                                                                                   |
| `docs/lessons/<date>-<slug>.md`                                                                    | whoever learns it, new file each                      | never edit an existing lesson                                                                                                     |
| `CLAUDE.md`, `README.md`, `.github/**`, `docker-compose*.yml`, `Dockerfile`                        | nobody in stage 2                                     | a track that needs a change says so in its PR instead                                                                             |

Per worktree setup (each agent):

```bash
git fetch origin && git worktree add -b <branch> ../ott-<track> origin/main
cd ../ott-<track> && pnpm install
docker info > /dev/null 2>&1 || echo "Docker daemon down: stop and say so"
docker compose -f docker-compose.dev.yml up -d db
docker compose -f docker-compose.dev.yml exec db psql -U postgres -c 'CREATE DATABASE ott_test_<track>'
# .env (uncommitted): DATABASE_URL_TEST=postgres://…/ott_test_<track>   (lesson: shared-test-database-between-worktrees)
```

Each track's PR description lists its decisions (from its own decisions file) and the result of
`pnpm turbo run typecheck lint test build`.

## File structure

```
apps/api/migrations/<ts>_stage_2_time_entries.sql          0.1  schema
packages/api-contract/src/index.ts                          0.2  all new shapes
packages/api-contract/src/pairing-code.ts                   0.2  normalize/format pairing codes
packages/api-contract/src/index.test.ts                     0.2  schema edges (vitest)
apps/api/src/support-points/*                               A1   CRUD
apps/api/src/employees/*                                    A2   CRUD + next-code
apps/api/src/devices/device-registrations.service.ts        A3   registration, pairing, revoke
apps/api/src/devices/pairing.controller.ts                  A3   POST /device/pair
apps/api/src/sync/{sync.module,sync.controller,sync.service,sync.repository,flags}.ts   A4/A5
apps/api/test/{support-points,employees,devices,sync}.test.ts
packages/ui/src/components/{dialog,alert-dialog,select,textarea}.tsx                    B1
apps/admin/src/lib/api.ts (+ mutations), lib/time.ts, lib/form.ts                       B1
apps/admin/src/app/(shell)/support-points/**, employees/**, devices/**                  B2–B5
apps/mobile/src/services/database/{sql-database,expo-sqlite-database,migrations,migrate}.ts   C1
apps/mobile/test/node-sqlite-database.ts                                                C1
apps/mobile/src/features/time-entries/model/{types,time-entries-repository}.ts          C2
apps/mobile/src/features/pairing/**                                                     C3
apps/mobile/src/features/punch/{model,viewmodel,view}/**                                C5
apps/mobile/src/features/sync/{model,viewmodel,view}/**                                 C6/C7
apps/mobile/app/{pair,punch,device,pending,employees}.tsx, app/batches/{index,[id]}.tsx C8
```

---

## Track 0 — Foundation (one PR: `feat/stage-2-foundation`)

### Task 0.1: Migration `stage_2_time_entries`

**Files:**

- Create: `apps/api/migrations/<generated>_stage_2_time_entries.sql`
- Modify: `apps/api/src/db/seed.dev.ts` (codes for demo employees)
- Test: `apps/api/test/migration-stage-2.test.ts`

**Interfaces:**

- Produces: tables/columns of spec §4, used by every later API task.

- [ ] **Step 1: Generate the file**

Run: `pnpm --filter api db:migrate:new --name stage_2_time_entries`
Expected: prints the new path `apps/api/migrations/2026…_stage_2_time_entries.sql`.

- [ ] **Step 2: Write the failing test**

```ts
// apps/api/test/migration-stage-2.test.ts
import { Client } from 'pg';
import { beforeAll, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate';
import { seedDev, DEMO_COMPANY_ID } from '../src/db/seed.dev';
import { resetDatabase, sql, testDatabaseUrl } from './helpers';

describe('migration stage_2_time_entries', () => {
  beforeAll(async () => {
    await resetDatabase();
    await seedDev(testDatabaseUrl(), () => undefined);
  });

  it('gives every seeded employee a code in range, unique per company', async () => {
    const rows = await sql<{ code: number }>('SELECT code FROM employees WHERE company_id = $1', [DEMO_COMPANY_ID]);
    expect(rows.length).toBe(11);
    const codes = rows.map((r) => r.code);
    expect(new Set(codes).size).toBe(codes.length);
    codes.forEach((c) => expect(c).toBeGreaterThanOrEqual(0));
  });

  it('refuses a code out of range', async () => {
    await expect(sql('UPDATE employees SET code = 10000 WHERE registration = $1', ['1001'])).rejects.toThrow(
      /employees_code_range/,
    );
  });

  it('refuses two active employees with the same code but allows it when one is inactive', async () => {
    const [a, b] = await sql<{ id: string; code: number }>(
      `SELECT id, code FROM employees WHERE company_id = $1 ORDER BY registration LIMIT 2`,
      [DEMO_COMPANY_ID],
    );
    await expect(sql('UPDATE employees SET code = $1 WHERE id = $2', [a!.code, b!.id])).rejects.toThrow(
      /employees_company_code_active_key/,
    );
    await sql('UPDATE employees SET active = false WHERE id = $1', [a!.id]);
    await sql('UPDATE employees SET code = $1 WHERE id = $2', [a!.code, b!.id]);
  });

  it('defaults support point time zone and backfills paired_at', async () => {
    const [sp] = await sql<{ time_zone: string }>('SELECT time_zone FROM support_points LIMIT 1');
    expect(sp!.time_zone).toBe('America/Sao_Paulo');
  });

  it('backfills codes on a database that already had employees before the migration', async () => {
    // Re-run from scratch: apply only the stage-1 migrations, insert an employee without code, then migrate.
    const client = new Client({ connectionString: testDatabaseUrl() });
    await client.connect();
    await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await client.end();
    await migrate(testDatabaseUrl(), () => undefined, { until: '20261218152627_admin_setup' });
    await sql(`INSERT INTO companies (id, name) VALUES ($1, 'C')`, [DEMO_COMPANY_ID]);
    const [sp] = await sql<{ id: string }>(
      `INSERT INTO support_points (company_id, name) VALUES ($1, 'P') RETURNING id`,
      [DEMO_COMPANY_ID],
    );
    await sql(
      `INSERT INTO employees (company_id, support_point_id, name, registration) VALUES ($1, $2, 'A', 'r1'), ($1, $2, 'B', 'r2')`,
      [DEMO_COMPANY_ID, sp!.id],
    );
    await migrate(testDatabaseUrl(), () => undefined);
    const rows = await sql<{ code: number }>('SELECT code FROM employees ORDER BY registration');
    expect(rows.map((r) => r.code)).toEqual([0, 1]);
  });
});
```

`migrate` gets an optional third argument `{ until?: string }` (stop after the migration with that name). Add it
to `apps/api/src/db/migrate.ts`: in the loop over sorted files, `if (opts.until && applied === opts.until) break;`
after applying. It is used only by tests.

- [ ] **Step 3: Run it and see it fail**

Run: `pnpm --filter api test -- migration-stage-2`
Expected: FAIL: `column "code" does not exist`.

- [ ] **Step 4: Write the migration**

```sql
-- Stage 2: punch codes, device pairing, sync batches and time entries (spec 2026-12-18-stage-2-time-entries).
-- Additive only. Never edit once on main: add a new migration instead.

-- Support points: the IANA zone the admin uses to show this point's entries in local time.
ALTER TABLE support_points ADD COLUMN time_zone text NOT NULL DEFAULT 'America/Sao_Paulo';

-- Employees: numeric punch code 0..9999, unique among the company's ACTIVE employees (a deactivated
-- employee frees the code). Existing rows (dev databases; production has none) get sequential codes.
ALTER TABLE employees ADD COLUMN code integer;
WITH numbered AS (
  SELECT id, row_number() OVER (PARTITION BY company_id ORDER BY created_at, id) - 1 AS n FROM employees
)
UPDATE employees e SET code = numbered.n FROM numbered WHERE e.id = numbered.id;
ALTER TABLE employees ALTER COLUMN code SET NOT NULL;
ALTER TABLE employees ADD CONSTRAINT employees_code_range CHECK (code BETWEEN 0 AND 9999);
CREATE UNIQUE INDEX employees_company_code_active_key ON employees (company_id, code) WHERE active;

-- Devices: registration in the admin with a one-time pairing code (sha256 stored, never the code).
-- Status is derived: revoked_at set → revoked; paired_at null → pending; else active.
ALTER TABLE devices ADD COLUMN pairing_code_hash text;
ALTER TABLE devices ADD COLUMN pairing_expires_at timestamptz;
ALTER TABLE devices ADD COLUMN paired_at timestamptz;
ALTER TABLE devices ADD COLUMN revoked_by uuid REFERENCES admin_users (id) ON DELETE SET NULL;
ALTER TABLE devices ADD COLUMN last_sync_at timestamptz;
ALTER TABLE devices ADD COLUMN app_version text;
UPDATE devices SET paired_at = assigned_at;
CREATE UNIQUE INDEX devices_pairing_code_hash_key ON devices (pairing_code_hash) WHERE pairing_code_hash IS NOT NULL;
CREATE INDEX devices_company_id_idx ON devices (company_id);

-- One row per upload the API accepted. id comes from the phone: it is the idempotency key of the upload.
CREATE TABLE sync_batches (
  id                uuid PRIMARY KEY,
  company_id        uuid NOT NULL REFERENCES companies (id) ON DELETE RESTRICT,
  device_id         uuid NOT NULL REFERENCES devices (id) ON DELETE RESTRICT,
  support_point_id  uuid NOT NULL REFERENCES support_points (id) ON DELETE RESTRICT,
  device_sent_at    timestamptz NOT NULL,
  received_at       timestamptz NOT NULL DEFAULT now(),
  -- received_at - device_sent_at in ms (positive: the phone clock is behind). Includes network time.
  clock_skew_ms     bigint NOT NULL,
  entry_count       integer NOT NULL,
  accepted_count    integer NOT NULL,
  duplicate_count   integer NOT NULL,
  rejected_count    integer NOT NULL,
  -- Entries still waiting on the phone after this batch.
  queue_size        integer NOT NULL,
  app_version       text
);
CREATE INDEX sync_batches_device_received_idx ON sync_batches (device_id, received_at DESC);
CREATE INDEX sync_batches_company_received_idx ON sync_batches (company_id, received_at DESC);

-- A time entry. id comes from the phone (idempotency key). Never updated or deleted in stage 2.
CREATE TABLE time_entries (
  id                  uuid PRIMARY KEY,
  company_id          uuid NOT NULL REFERENCES companies (id) ON DELETE RESTRICT,
  employee_id         uuid NOT NULL REFERENCES employees (id) ON DELETE RESTRICT,
  employee_code       integer NOT NULL,
  support_point_id    uuid NOT NULL REFERENCES support_points (id) ON DELETE RESTRICT,
  -- The device that uploaded it (from the token) and the device id the phone had when punching (from the body).
  device_id           uuid NOT NULL REFERENCES devices (id) ON DELETE RESTRICT,
  recorded_device_id  uuid NOT NULL,
  batch_id            uuid NOT NULL REFERENCES sync_batches (id) ON DELETE RESTRICT,
  recorded_at         timestamptz NOT NULL,
  tz_offset_minutes   smallint NOT NULL,
  device_sequence     bigint NOT NULL,
  received_at         timestamptz NOT NULL DEFAULT now(),
  flags               text[] NOT NULL DEFAULT '{}'
);
CREATE INDEX time_entries_company_recorded_idx ON time_entries (company_id, recorded_at DESC);
CREATE INDEX time_entries_employee_recorded_idx ON time_entries (employee_id, recorded_at DESC);
CREATE INDEX time_entries_batch_idx ON time_entries (batch_id);
CREATE INDEX time_entries_device_recorded_idx ON time_entries (device_id, recorded_at DESC);

-- Exactly what came in each batch, duplicates and rejections included (audit of "what came in this sync").
CREATE TABLE sync_batch_items (
  batch_id  uuid NOT NULL REFERENCES sync_batches (id) ON DELETE RESTRICT,
  entry_id  uuid NOT NULL,
  position  integer NOT NULL,
  status    text NOT NULL CHECK (status IN ('accepted', 'duplicate', 'rejected')),
  reason    text,
  payload   jsonb NOT NULL,
  PRIMARY KEY (batch_id, entry_id)
);
CREATE INDEX sync_batch_items_entry_idx ON sync_batch_items (entry_id);
```

- [ ] **Step 5: Give the dev seed codes**

In `apps/api/src/db/seed.dev.ts`, the employee insert becomes (code = registration number, which is 4 digits):

```ts
await client.query(
  `INSERT INTO employees (company_id, support_point_id, name, registration, role, code)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (company_id, registration) DO UPDATE SET code = EXCLUDED.code`,
  [DEMO_COMPANY_ID, SUPPORT_POINTS[e.sp]!.id, e.name, e.registration, e.role, Number(e.registration)],
);
```

- [ ] **Step 6: Run the migration tests and the whole API suite**

Run: `pnpm --filter api test`
Expected: the migration tests PASS. The existing tests also pass, because the repositories don't select the new columns yet.

- [ ] **Step 7: Commit** (contract is not touched yet, so this commit is green alone)

```bash
git add apps/api/migrations apps/api/src/db apps/api/test/migration-stage-2.test.ts
git commit -m "feat(api): add stage 2 schema for codes, pairing, batches and entries"
```

### Task 0.2: Contract

**Files:**

- Modify: `packages/api-contract/src/index.ts`
- Create: `packages/api-contract/src/pairing-code.ts`, `packages/api-contract/src/index.test.ts`
- Modify: `packages/api-contract/package.json` (add `vitest` dev dependency and `"test": "vitest run"` if absent)

**Interfaces:**

- Produces (exact names every track uses): `employeeCode`, `EMPLOYEE_CODE_MAX`, `TIME_ZONE_DEFAULT`, `timeZone`,
  `deviceStatus`, `createSupportPointBody`, `updateSupportPointBody`, `createEmployeeBody`, `updateEmployeeBody`,
  `employeeListQuery` (extended), `nextEmployeeCodeResponse`, `createDeviceRegistrationBody`,
  `deviceRegistrationResponse`, `pairDeviceBody`, `pairDeviceResponse`, `updateDeviceBody`, `deviceDetailResponse`,
  `SYNC_BATCH_MAX_ENTRIES`, `timeEntryUpload`, `syncBatchBody`, `syncEntryResult`, `syncBatchResponse`,
  `TIME_ENTRY_FLAGS`, `timeEntryFlag`, `syncBatch`, `syncBatchListQuery`, `syncBatchListResponse`, `syncBatchItem`,
  `syncBatchDetailResponse`, `SYNC_ITEM_REASONS`, `normalizePairingCode`, `formatPairingCode`,
  `PAIRING_CODE_ALPHABET`, `PAIRING_CODE_LENGTH`; and their `type X = z.infer<…>` aliases (PascalCase).

- [ ] **Step 1: Write the failing tests**

```ts
// packages/api-contract/src/index.test.ts
import { describe, expect, it } from 'vitest';
import {
  createEmployeeBody,
  formatPairingCode,
  normalizePairingCode,
  syncBatchBody,
  SYNC_BATCH_MAX_ENTRIES,
  timeZone,
} from './index';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const entry = (n: number) => ({
  id: uuid(n),
  employeeId: uuid(1000),
  employeeCode: 42,
  supportPointId: uuid(2000),
  recordedDeviceId: uuid(3000),
  recordedAt: '2026-12-18T08:01:00.000-03:00',
  tzOffsetMinutes: -180,
  sequence: n,
});

describe('employee code', () => {
  const base = { name: 'Ana', registration: '1001', supportPointId: uuid(1) };
  it.each([0, 1, 9999])('accepts %i', (code) =>
    expect(createEmployeeBody.safeParse({ ...base, code }).success).toBe(true),
  );
  it.each([-1, 10000, 1.5])('refuses %d', (code) =>
    expect(createEmployeeBody.safeParse({ ...base, code }).success).toBe(false),
  );
});

describe('pairing code', () => {
  it('normalizes case, dashes, spaces and look-alike letters', () => {
    expect(normalizePairingCode(' k7q4-m2xp ')).toBe('K7Q4M2XP');
    expect(normalizePairingCode('O1IL-0000')).toBe('01110000');
  });
  it('returns null for wrong length or characters', () => {
    expect(normalizePairingCode('K7Q4')).toBeNull();
    expect(normalizePairingCode('K7Q4-M2XU')).toBeNull();
  });
  it('formats with a dash in the middle', () => expect(formatPairingCode('K7Q4M2XP')).toBe('K7Q4-M2XP'));
});

describe('sync batch', () => {
  it('accepts a valid batch', () => {
    const r = syncBatchBody.safeParse({
      id: uuid(9),
      sentAt: '2026-12-18T08:02:00Z',
      queueSize: 0,
      entries: [entry(1)],
    });
    expect(r.success).toBe(true);
  });
  it('refuses duplicate entry ids', () => {
    const r = syncBatchBody.safeParse({
      id: uuid(9),
      sentAt: '2026-12-18T08:02:00Z',
      queueSize: 0,
      entries: [entry(1), entry(1)],
    });
    expect(r.success).toBe(false);
  });
  it('refuses more than the cap and an empty batch', () => {
    const many = Array.from({ length: SYNC_BATCH_MAX_ENTRIES + 1 }, (_, i) => entry(i + 1));
    expect(
      syncBatchBody.safeParse({ id: uuid(9), sentAt: '2026-12-18T08:02:00Z', queueSize: 0, entries: many }).success,
    ).toBe(false);
    expect(
      syncBatchBody.safeParse({ id: uuid(9), sentAt: '2026-12-18T08:02:00Z', queueSize: 0, entries: [] }).success,
    ).toBe(false);
  });
});

describe('time zone', () => {
  it('accepts IANA zones and refuses garbage', () => {
    expect(timeZone.safeParse('America/Manaus').success).toBe(true);
    expect(timeZone.safeParse('Mars/Olympus').success).toBe(false);
  });
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm --filter @repo/api-contract test`
Expected: FAIL: `createEmployeeBody` / `normalizePairingCode` not exported.

- [ ] **Step 3: Write `pairing-code.ts`**

```ts
// packages/api-contract/src/pairing-code.ts
/** Crockford base32: no I, L, O, U, so a code read aloud or typed on a phone is not ambiguous. */
export const PAIRING_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const PAIRING_CODE_LENGTH = 8;

/** Upper-cases, drops spaces and dashes, maps O→0 and I/L→1. Null when it cannot be a pairing code. */
export function normalizePairingCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== PAIRING_CODE_LENGTH) return null;
  for (const ch of s) if (!PAIRING_CODE_ALPHABET.includes(ch)) return null;
  return s;
}

/** `K7Q4M2XP` → `K7Q4-M2XP` (display only). */
export function formatPairingCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
```

- [ ] **Step 4: Extend `index.ts`**

Add `export * from './pairing-code';` at the top (after the zod import). Then apply these edits.

Error codes: add to `ERROR_CODES`:

```ts
  /** POST /support-points, PATCH: another point of the company has this name (409). */
  SUPPORT_POINT_NAME_TAKEN: 'SUPPORT_POINT_NAME_TAKEN',
  /** POST/PATCH /employees: another active employee of the company has this code (409). */
  EMPLOYEE_CODE_TAKEN: 'EMPLOYEE_CODE_TAKEN',
  /** POST /device/pair: unknown, used or expired code (400). One message for all three on purpose. */
  PAIRING_CODE_INVALID: 'PAIRING_CODE_INVALID',
  /** POST /device/sync-batches: the batch id belongs to another company (409). */
  BATCH_ID_CONFLICT: 'BATCH_ID_CONFLICT',
```

Entities: replace `supportPoint`, `employee` and `device` with:

```ts
export const TIME_ZONE_DEFAULT = 'America/Sao_Paulo';
/** IANA time zone name, checked against the runtime's Intl database. */
export const timeZone = z
  .string()
  .min(1)
  .max(64)
  .refine(
    (tz) => {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    },
    { message: 'Unknown time zone.' },
  );

export const supportPoint = z.object({
  id,
  companyId: id,
  name: z.string(),
  address: z.string().nullable(),
  /** Zone the admin uses to show this point's entries (responses are not re-validated against Intl). */
  timeZone: z.string(),
  active: z.boolean(),
  employeeCount: z.number().int().nonnegative(),
});
export type SupportPoint = z.infer<typeof supportPoint>;

export const EMPLOYEE_CODE_MAX = 9999;
/** The number an employee types on the phone. Integer: 0042 and 42 are the same code. */
export const employeeCode = z.number().int().min(0).max(EMPLOYEE_CODE_MAX);

export const employee = z.object({
  id,
  /** Home support point (D3: the employee can punch at any point of the company). */
  supportPointId: id,
  name: z.string(),
  code: employeeCode,
  /** Company-issued registration number shown on the badge. */
  registration: z.string(),
  role: z.string().nullable(),
  active: z.boolean(),
});
export type Employee = z.infer<typeof employee>;

export const deviceStatus = z.enum(['pending', 'active', 'revoked']);
export type DeviceStatus = z.infer<typeof deviceStatus>;

export const device = z.object({
  id,
  name: z.string(),
  supportPointId: id,
  status: deviceStatus,
  assignedAt: isoDate,
  pairedAt: isoDate.nullable(),
  lastSeenAt: isoDate.nullable(),
  lastSyncAt: isoDate.nullable(),
  revokedAt: isoDate.nullable(),
  appVersion: z.string().nullable(),
  /** queue_size of the device's last batch (entries waiting on the phone); null before the first sync. */
  lastQueueSize: z.number().int().nonnegative().nullable(),
});
export type Device = z.infer<typeof device>;
```

Company data section: replace the `employeeListQuery` and add bodies:

```ts
/** POST /support-points */
export const createSupportPointBody = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(300).nullable().optional(),
  timeZone: timeZone.default(TIME_ZONE_DEFAULT),
});
export type CreateSupportPointBody = z.infer<typeof createSupportPointBody>;

/** PATCH /support-points/:id (every field optional) */
export const updateSupportPointBody = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  address: z.string().trim().max(300).nullable().optional(),
  timeZone: timeZone.optional(),
  active: z.boolean().optional(),
});
export type UpdateSupportPointBody = z.infer<typeof updateSupportPointBody>;

/** GET /employees?supportPointId=&active=true|false&q= (all optional) */
export const employeeListQuery = z.object({
  supportPointId: id.optional(),
  active: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  q: z.string().trim().max(100).optional(),
});
export type EmployeeListQuery = z.infer<typeof employeeListQuery>;

/** POST /employees */
export const createEmployeeBody = z.object({
  name: z.string().trim().min(1).max(120),
  code: employeeCode,
  registration: z.string().trim().min(1).max(40),
  role: z.string().trim().max(80).nullable().optional(),
  supportPointId: id,
});
export type CreateEmployeeBody = z.infer<typeof createEmployeeBody>;

/** PATCH /employees/:id */
export const updateEmployeeBody = createEmployeeBody.partial().extend({ active: z.boolean().optional() });
export type UpdateEmployeeBody = z.infer<typeof updateEmployeeBody>;

/** GET /employees/next-code: lowest code free among active employees; null when all are taken. */
export const nextEmployeeCodeResponse = z.object({ code: employeeCode.nullable() });
export type NextEmployeeCodeResponse = z.infer<typeof nextEmployeeCodeResponse>;
```

Devices section: keep `assignDeviceBody`/`assignDeviceResponse`/`deviceListResponse`/`deviceEmployeesResponse`
and add:

```ts
/** POST /device-registrations (admin): creates a pending device and its one-time pairing code. */
export const createDeviceRegistrationBody = z.object({
  name: z.string().trim().min(1).max(100),
  supportPointId: id,
});
export type CreateDeviceRegistrationBody = z.infer<typeof createDeviceRegistrationBody>;

/** Also the response of POST /devices/:id/pairing-code. The code is shown once; the API keeps only its hash. */
export const deviceRegistrationResponse = z.object({
  device,
  pairingCode: z.string(),
  pairingExpiresAt: isoDate,
});
export type DeviceRegistrationResponse = z.infer<typeof deviceRegistrationResponse>;

/** POST /device/pair (public, rate-limited). */
export const pairDeviceBody = z.object({ code: z.string().min(1).max(32) });
export type PairDeviceBody = z.infer<typeof pairDeviceBody>;
export const pairDeviceResponse = assignDeviceResponse;
export type PairDeviceResponse = AssignDeviceResponse;

/** PATCH /devices/:id */
export const updateDeviceBody = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  supportPointId: id.optional(),
});
export type UpdateDeviceBody = z.infer<typeof updateDeviceBody>;

/** GET /devices/:id */
export const deviceDetailResponse = z.object({ device, supportPoint });
export type DeviceDetailResponse = z.infer<typeof deviceDetailResponse>;
```

Change the comment on `deviceEmployeesResponse` to: `GET /device/employees (device token): every active employee
of the company (D3) and the device's current support point.`

New section `// ── Sync ──` before Health:

```ts
export const SYNC_BATCH_MAX_ENTRIES = 200;

/** One entry as the phone uploads it. `id` is made by the phone (UUID v4): the idempotency key. */
export const timeEntryUpload = z.object({
  id,
  employeeId: id,
  employeeCode,
  supportPointId: id,
  /** Device id the phone had when punching; can differ from the uploading device after a re-pairing. */
  recordedDeviceId: id,
  recordedAt: isoDate,
  tzOffsetMinutes: z.number().int().min(-840).max(840),
  /** Local monotonic counter (SQLite AUTOINCREMENT). */
  sequence: z.number().int().nonnegative(),
});
export type TimeEntryUpload = z.infer<typeof timeEntryUpload>;

/** POST /device/sync-batches. Resending the same `id` returns the stored result. */
export const syncBatchBody = z
  .object({
    id,
    sentAt: isoDate,
    queueSize: z.number().int().nonnegative(),
    entries: z.array(timeEntryUpload).min(1).max(SYNC_BATCH_MAX_ENTRIES),
  })
  .refine((b) => new Set(b.entries.map((e) => e.id)).size === b.entries.length, {
    message: 'Entry ids must be unique within a batch.',
    path: ['entries'],
  });
export type SyncBatchBody = z.infer<typeof syncBatchBody>;

export const SYNC_ITEM_REASONS = ['EMPLOYEE_NOT_FOUND', 'SUPPORT_POINT_NOT_FOUND', 'ID_CONFLICT'] as const;
export const syncItemStatus = z.enum(['accepted', 'duplicate', 'rejected']);
export type SyncItemStatus = z.infer<typeof syncItemStatus>;

export const syncEntryResult = z.object({ id, status: syncItemStatus, reason: z.string().nullable() });
export type SyncEntryResult = z.infer<typeof syncEntryResult>;

const syncCounts = z.object({
  accepted: z.number().int().nonnegative(),
  duplicate: z.number().int().nonnegative(),
  rejected: z.number().int().nonnegative(),
});

export const syncBatchResponse = z.object({
  batchId: id,
  /** Server time the batch was first received (also the phone's clock reference). */
  receivedAt: isoDate,
  clockSkewMs: z.number().int(),
  /** True when this id had already been received: nothing new was written. */
  replayed: z.boolean(),
  results: z.array(syncEntryResult),
  counts: syncCounts,
});
export type SyncBatchResponse = z.infer<typeof syncBatchResponse>;

export const TIME_ENTRY_FLAGS = [
  'clock_skew',
  'future',
  'clock_rewind',
  'before_registration',
  'code_changed',
] as const;
export const timeEntryFlag = z.enum(TIME_ENTRY_FLAGS);
export type TimeEntryFlag = z.infer<typeof timeEntryFlag>;

export const syncBatch = z.object({
  id,
  deviceId: id,
  supportPointId: id,
  deviceSentAt: isoDate,
  receivedAt: isoDate,
  clockSkewMs: z.number().int(),
  entryCount: z.number().int().nonnegative(),
  acceptedCount: z.number().int().nonnegative(),
  duplicateCount: z.number().int().nonnegative(),
  rejectedCount: z.number().int().nonnegative(),
  queueSize: z.number().int().nonnegative(),
  appVersion: z.string().nullable(),
});
export type SyncBatch = z.infer<typeof syncBatch>;

/** GET /devices/:id/sync-batches?before=<iso>&limit=<1..100> */
export const syncBatchListQuery = z.object({
  before: isoDate.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type SyncBatchListQuery = z.infer<typeof syncBatchListQuery>;
export const syncBatchListResponse = z.object({ batches: z.array(syncBatch), nextBefore: isoDate.nullable() });
export type SyncBatchListResponse = z.infer<typeof syncBatchListResponse>;

export const syncBatchItem = z.object({
  entryId: id,
  position: z.number().int().nonnegative(),
  status: syncItemStatus,
  reason: z.string().nullable(),
  employeeId: id.nullable(),
  employeeCode,
  employeeName: z.string().nullable(),
  supportPointId: id,
  recordedDeviceId: id,
  recordedAt: isoDate,
  tzOffsetMinutes: z.number().int(),
  /** Flags of the stored entry (empty for rejected items). */
  flags: z.array(timeEntryFlag),
});
export type SyncBatchItem = z.infer<typeof syncBatchItem>;

/** GET /sync-batches/:id */
export const syncBatchDetailResponse = z.object({
  batch: syncBatch,
  device,
  supportPoint,
  items: z.array(syncBatchItem),
});
export type SyncBatchDetailResponse = z.infer<typeof syncBatchDetailResponse>;
```

- [ ] **Step 5: Run the contract tests and build**

Run: `pnpm --filter @repo/api-contract test && pnpm --filter @repo/api-contract build`
Expected: PASS; `dist/` rebuilt.

- [ ] **Step 6: See what breaks downstream**

Run: `pnpm turbo run typecheck`
Expected: FAIL in `api` (employee/support point/device mappers lack new fields) and `mobile` (mock transport).
Do not commit yet; Task 0.3 fixes them in the same commit.

### Task 0.3: Keep the consumers green (same commit as 0.2)

**Files:**

- Modify: `apps/api/src/employees/employees.repository.ts`, `apps/api/src/support-points/support-points.repository.ts`,
  `apps/api/src/devices/devices.repository.ts`
- Modify: `apps/mobile/src/services/api/mock.ts`
- Test: `apps/api/test/api.test.ts` (extend existing assertions)

- [ ] **Step 1: Write the failing assertions** in `apps/api/test/api.test.ts`, in the existing employee and device
      describe blocks:

```ts
it('employees carry their punch code', async () => {
  const token = await adminToken();
  const res = await http.get('/employees').set('Authorization', `Bearer ${token}`).expect(200);
  const { employees } = employeeListResponse.parse(res.body);
  expect(employees.find((e) => e.registration === '1001')!.code).toBe(1001);
});

it('support points carry their time zone', async () => {
  const token = await adminToken();
  const res = await http.get('/support-points').set('Authorization', `Bearer ${token}`).expect(200);
  expect(supportPointListResponse.parse(res.body).supportPoints[0]!.timeZone).toBe('America/Sao_Paulo');
});
```

- [ ] **Step 2: Update the API mappers**

`employees.repository.ts`: add `code: number` to `EmployeeRow`, `code` to `SELECT`
(`SELECT id, support_point_id, name, code, registration, role, active FROM employees`) and `code: r.code` to
`toEmployee`. Keep the `ORDER BY name` lines.

`support-points.repository.ts`: add `time_zone: string` to the row, `sp.time_zone` to `SELECT`,
`timeZone: r.time_zone` to the mapper.

`devices.repository.ts`: replace `DeviceRow`, `COLUMNS` and `toRecord` with:

```ts
interface DeviceRow {
  id: string;
  company_id: string;
  support_point_id: string;
  name: string;
  token_version: number;
  assigned_at: Date;
  paired_at: Date | null;
  last_seen_at: Date | null;
  last_sync_at: Date | null;
  revoked_at: Date | null;
  app_version: string | null;
  last_queue_size: number | null;
}

const COLUMNS = `d.id, d.company_id, d.support_point_id, d.name, d.token_version, d.assigned_at, d.paired_at,
  d.last_seen_at, d.last_sync_at, d.revoked_at, d.app_version,
  (SELECT b.queue_size FROM sync_batches b WHERE b.device_id = d.id ORDER BY b.received_at DESC LIMIT 1)
    AS last_queue_size`;

const statusOf = (r: DeviceRow): Device['status'] => (r.revoked_at ? 'revoked' : r.paired_at ? 'active' : 'pending');

const toRecord = (r: DeviceRow): DeviceRecord => ({
  device: {
    id: r.id,
    name: r.name,
    supportPointId: r.support_point_id,
    status: statusOf(r),
    assignedAt: iso(r.assigned_at),
    pairedAt: isoOrNull(r.paired_at),
    lastSeenAt: isoOrNull(r.last_seen_at),
    lastSyncAt: isoOrNull(r.last_sync_at),
    revokedAt: isoOrNull(r.revoked_at),
    appVersion: r.app_version,
    lastQueueSize: r.last_queue_size,
  },
  companyId: r.company_id,
  tokenVersion: r.token_version,
  revoked: r.revoked_at !== null,
});
```

Every query in the file reads `FROM devices d`. The `INSERT … RETURNING` and `UPDATE … RETURNING` statements can't
use the subquery alias, so they return `id` and then call `findById`. The stage-1 `create` (phone assignment)
also sets `paired_at = now()`, and `reassign` sets `paired_at = now()`.

- [ ] **Step 3: Update the mobile mock**

In `apps/mobile/src/services/api/mock.ts`: add `timeZone: 'America/Sao_Paulo'` to each `POINTS` item, and
`code: Number(registration)` to each employee (`code: 1001`, `1002`, `2001`). The `POST /devices` handler builds
the full `device`:

```ts
        device: {
          id, name: body.name, supportPointId: sp.id, status: 'active', assignedAt, pairedAt: assignedAt,
          lastSeenAt: null, lastSyncAt: null, revokedAt: null, appVersion: null, lastQueueSize: null,
        },
```

- [ ] **Step 4: Verify everything**

Run: `pnpm turbo run typecheck lint test build`
Expected: all green.

- [ ] **Step 5: Commit**

```bash
git add packages/api-contract apps/api/src apps/api/test/api.test.ts apps/mobile/src/services/api/mock.ts
git commit -m "feat(contract): add stage 2 shapes for codes, devices and sync batches"
```

### Task 0.4: Node engine, decisions and PR

- [ ] **Step 1:** Root `package.json`: `"engines": { "node": ">=22.13" }` (Track C's tests use `node:sqlite`, which
      needs no flag from 22.13; CI uses 22). Commit `build: require node 22.13 for the built-in sqlite module`.
- [ ] **Step 2:** If anything was decided while implementing Track 0, append a dated section to
      `docs/decisions/2026-12-18-stage-2-time-entries.md` (D1–D15 are already recorded there) and commit it with `docs:`.
- [ ] **Step 3:** Push; open the PR "feat: stage 2 foundation (schema and contract)". Merge it when CI is green,
      before A, B and C start.

---

## Track A — API (`feat/api-time-entries`)

Shared helper first, used by A1–A3. In `apps/api/src/common/pg-errors.ts`:

```ts
/** True when `err` is a Postgres unique violation of `constraint` (pg error 23505). */
export function isUniqueViolation(err: unknown, constraint: string): boolean {
  const e = err as { code?: string; constraint?: string };
  return e?.code === '23505' && e.constraint === constraint;
}
```

Every test file below follows `apps/api/test/api.test.ts`: `resetDatabase()`, `seedDev()`, `createTestApp({ SETUP_TOKEN })`,
`POST /setup`, then an admin token. Add to `test/helpers.ts` (owned by Track A):

```ts
export interface TestCtx {
  app: INestApplication;
  http: ReturnType<typeof request>;
  auth: { Authorization: string };
}

/** Fresh database + dev seed + first admin through /setup; returns the app and the admin's auth header. */
export async function bootstrap(): Promise<TestCtx> {
  await resetDatabase();
  await seed(testDatabaseUrl(), () => undefined);
  await seedDev(testDatabaseUrl(), () => undefined);
  const { app, http } = await createTestApp({ SETUP_TOKEN });
  await http
    .post('/setup')
    .send({ token: SETUP_TOKEN, ...ADMIN })
    .expect(201);
  const res = await http.post('/auth/login').send({ email: ADMIN.email, password: ADMIN.password }).expect(200);
  return { app, http, auth: { Authorization: `Bearer ${loginResponse.parse(res.body).accessToken}` } };
}

/**
 * A second company with its own admin (other@ott.local) and one support point named "Other P", created once with
 * SQL (idempotent). Returns that admin's auth header and the point id. Used for company-isolation tests.
 */
export async function otherCompanyAdmin(
  http: ReturnType<typeof request>,
): Promise<{ auth: { Authorization: string }; pointId: string }> {
  const hash = bcrypt.hashSync('other-admin-password-123', 4);
  const [company] = await sql<{ id: string }>(
    `INSERT INTO companies (id, name) VALUES ('0b9f5a3e-6d1c-4a43-9a51-1d5d1f3c9999', 'Other Co')
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
  );
  await sql(
    `INSERT INTO admin_users (company_id, name, email, password_hash) VALUES ($1, 'Other', 'other@ott.local', $2)
     ON CONFLICT (lower(email)) DO NOTHING`,
    [company!.id, hash],
  );
  const [point] = await sql<{ id: string }>(
    `INSERT INTO support_points (company_id, name) VALUES ($1, 'Other P')
     ON CONFLICT (company_id, name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    [company!.id],
  );
  const res = await http
    .post('/auth/login')
    .send({ email: 'other@ott.local', password: 'other-admin-password-123' })
    .expect(200);
  return { auth: { Authorization: `Bearer ${loginResponse.parse(res.body).accessToken}` }, pointId: point!.id };
}
```

`SETUP_TOKEN` and `ADMIN` move from `api.test.ts` into `helpers.ts` (exported) and `api.test.ts` imports them.
`bcrypt` is `bcryptjs`, already a dependency.

### Task A1: Support points CRUD

**Files:**

- Modify: `apps/api/src/support-points/support-points.repository.ts`, `support-points.controller.ts`
- Create: `apps/api/src/common/pg-errors.ts`
- Test: `apps/api/test/support-points.test.ts`

**Interfaces:**

- Consumes: `createSupportPointBody`, `updateSupportPointBody`, `supportPoint` (Task 0.2).
- Produces: `SupportPointsRepository.create(companyId, body)`, `.update(id, companyId, body)` returning
  `SupportPoint | null`; routes `GET/POST /support-points`, `GET/PATCH /support-points/:id`.

- [ ] **Step 1: Failing tests**

```ts
// apps/api/test/support-points.test.ts
import { errorBody, supportPoint } from '@repo/api-contract';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrap, otherCompanyAdmin, type TestCtx } from './helpers';

let ctx: TestCtx;
beforeAll(async () => {
  ctx = await bootstrap();
});

describe('support points', () => {
  it('creates with the default time zone and reads it back', async () => {
    const res = await ctx.http.post('/support-points').set(ctx.auth).send({ name: 'Lake Base' }).expect(201);
    const sp = supportPoint.parse(res.body);
    expect(sp.timeZone).toBe('America/Sao_Paulo');
    await ctx.http.get(`/support-points/${sp.id}`).set(ctx.auth).expect(200);
  });

  it('refuses a duplicate name with 409 SUPPORT_POINT_NAME_TAKEN', async () => {
    const res = await ctx.http.post('/support-points').set(ctx.auth).send({ name: 'North Base' }).expect(409);
    expect(errorBody.parse(res.body).code).toBe('SUPPORT_POINT_NAME_TAKEN');
  });

  it('refuses an unknown time zone with 400', async () => {
    await ctx.http.post('/support-points').set(ctx.auth).send({ name: 'X', timeZone: 'Mars/Base' }).expect(400);
  });

  it('updates name, zone and active', async () => {
    const created = supportPoint.parse(
      (await ctx.http.post('/support-points').set(ctx.auth).send({ name: 'Temp' }).expect(201)).body,
    );
    const res = await ctx.http
      .patch(`/support-points/${created.id}`)
      .set(ctx.auth)
      .send({ name: 'Temp 2', timeZone: 'America/Manaus', active: false })
      .expect(200);
    expect(supportPoint.parse(res.body)).toMatchObject({ name: 'Temp 2', timeZone: 'America/Manaus', active: false });
  });

  it("answers 404 for another company's point", async () => {
    const other = await otherCompanyAdmin(ctx.http);
    const [sp] = (await ctx.http.get('/support-points').set(ctx.auth)).body.supportPoints;
    await ctx.http.get(`/support-points/${sp.id}`).set(other.auth).expect(404);
    await ctx.http.patch(`/support-points/${sp.id}`).set(other.auth).send({ name: 'Hijack' }).expect(404);
  });
});
```

- [ ] **Step 2: Run and see it fail**

Run: `pnpm --filter api test -- support-points`
Expected: FAIL with 404 on `POST /support-points`.

- [ ] **Step 3: Implement**

Repository additions:

```ts
  async create(companyId: string, body: CreateSupportPointBody): Promise<SupportPoint> {
    try {
      const row = await this.db.one<{ id: string }>(
        `INSERT INTO support_points (company_id, name, address, time_zone) VALUES ($1, $2, $3, $4) RETURNING id`,
        [companyId, body.name, body.address ?? null, body.timeZone],
      );
      return (await this.findInCompany(row!.id, companyId))!;
    } catch (err) {
      if (isUniqueViolation(err, 'support_points_company_id_name_key')) throw nameTaken();
      throw err;
    }
  }

  async update(id: string, companyId: string, body: UpdateSupportPointBody): Promise<SupportPoint | null> {
    try {
      const row = await this.db.one<{ id: string }>(
        `UPDATE support_points SET
           name      = COALESCE($3, name),
           address   = CASE WHEN $4::boolean THEN $5 ELSE address END,
           time_zone = COALESCE($6, time_zone),
           active    = COALESCE($7, active),
           updated_at = now()
         WHERE id = $1 AND company_id = $2 RETURNING id`,
        [id, companyId, body.name ?? null, body.address !== undefined, body.address ?? null, body.timeZone ?? null,
         body.active ?? null],
      );
      return row ? this.findInCompany(row.id, companyId) : null;
    } catch (err) {
      if (isUniqueViolation(err, 'support_points_company_id_name_key')) throw nameTaken();
      throw err;
    }
  }
```

with `const nameTaken = () => new ApiException(409, 'SUPPORT_POINT_NAME_TAKEN', 'Another support point already has this name.');`.
The constraint name `support_points_company_id_name_key` is Postgres' default for `UNIQUE (company_id, name)`.
Check it with `\d support_points` once.

Controller additions:

```ts
  @Get(':id')
  async get(@CurrentAdmin() admin: Admin, @Param('id', ParseUUIDPipe) id: string): Promise<SupportPoint> {
    const sp = await this.supportPoints.findInCompany(id, admin.companyId);
    if (!sp) throw notFound('Support point not found.');
    return sp;
  }

  @Post()
  create(
    @CurrentAdmin() admin: Admin,
    @Body(new ZodValidationPipe(createSupportPointBody)) body: CreateSupportPointBody,
  ): Promise<SupportPoint> {
    return this.supportPoints.create(admin.companyId, body);
  }

  @Patch(':id')
  async update(
    @CurrentAdmin() admin: Admin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateSupportPointBody)) body: UpdateSupportPointBody,
  ): Promise<SupportPoint> {
    const sp = await this.supportPoints.update(id, admin.companyId, body);
    if (!sp) throw notFound('Support point not found.');
    return sp;
  }
```

`ParseUUIDPipe` errors must come out as `{ code: 'BAD_REQUEST', … }`: check that `HttpExceptionFilter` maps Nest's
`BadRequestException`; if not, pass `new ParseUUIDPipe({ exceptionFactory: () => badRequest('Invalid id.') })`.

- [ ] **Step 4: Run** `pnpm --filter api test -- support-points` → PASS.
- [ ] **Step 5: Commit** `feat(api): add support point create, read and update`

### Task A2: Employees CRUD and next free code

**Files:**

- Modify: `apps/api/src/employees/employees.repository.ts`, `employees.controller.ts`
- Test: `apps/api/test/employees.test.ts`

**Interfaces:**

- Consumes: `createEmployeeBody`, `updateEmployeeBody`, `employeeListQuery`, `nextEmployeeCodeResponse`.
- Produces: `EmployeesRepository.listByCompany(companyId, filter: { supportPointId?, active?, q? })`,
  `.findInCompany(id, companyId)`, `.create(companyId, body)`, `.update(id, companyId, body)`,
  `.nextFreeCode(companyId)`, `.listActiveByCompany(companyId)`, `.findManyInCompany(companyId, ids)`.

- [ ] **Step 1: Failing tests**

```ts
// apps/api/test/employees.test.ts
import { employee, employeeListResponse, errorBody, nextEmployeeCodeResponse } from '@repo/api-contract';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrap, otherCompanyAdmin, type TestCtx } from './helpers';

let ctx: TestCtx;
let pointId: string;
beforeAll(async () => {
  ctx = await bootstrap();
  pointId = (await ctx.http.get('/support-points').set(ctx.auth)).body.supportPoints[0].id;
});

const body = (over: Record<string, unknown> = {}) => ({
  name: 'Zoe Test',
  code: 7,
  registration: 'Z-1',
  supportPointId: pointId,
  ...over,
});

describe('employees', () => {
  it('suggests the lowest free code', async () => {
    const res = await ctx.http.get('/employees/next-code').set(ctx.auth).expect(200);
    expect(nextEmployeeCodeResponse.parse(res.body).code).toBe(0); // seed uses 1001..3004
  });

  it('creates, reads and lists by search', async () => {
    const created = employee.parse((await ctx.http.post('/employees').set(ctx.auth).send(body()).expect(201)).body);
    expect(created.code).toBe(7);
    await ctx.http.get(`/employees/${created.id}`).set(ctx.auth).expect(200);
    const list = employeeListResponse.parse((await ctx.http.get('/employees?q=zoe').set(ctx.auth).expect(200)).body);
    expect(list.employees.map((e) => e.id)).toEqual([created.id]);
    const byCode = employeeListResponse.parse((await ctx.http.get('/employees?q=7').set(ctx.auth)).body);
    expect(byCode.employees.some((e) => e.id === created.id)).toBe(true);
  });

  it('refuses a taken code with 409 EMPLOYEE_CODE_TAKEN', async () => {
    const res = await ctx.http
      .post('/employees')
      .set(ctx.auth)
      .send(body({ code: 1001, registration: 'Z-2' }))
      .expect(409);
    expect(errorBody.parse(res.body).code).toBe('EMPLOYEE_CODE_TAKEN');
  });

  it('lets only one of two concurrent creates with the same code win', async () => {
    const [a, b] = await Promise.all([
      ctx.http
        .post('/employees')
        .set(ctx.auth)
        .send(body({ code: 55, registration: 'C-1' })),
      ctx.http
        .post('/employees')
        .set(ctx.auth)
        .send(body({ code: 55, registration: 'C-2' })),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
  });

  it('frees the code on deactivation and refuses reactivation when reused', async () => {
    const first = employee.parse(
      (
        await ctx.http
          .post('/employees')
          .set(ctx.auth)
          .send(body({ code: 88, registration: 'R-1' }))
      ).body,
    );
    await ctx.http.patch(`/employees/${first.id}`).set(ctx.auth).send({ active: false }).expect(200);
    await ctx.http
      .post('/employees')
      .set(ctx.auth)
      .send(body({ code: 88, registration: 'R-2' }))
      .expect(201);
    const res = await ctx.http.patch(`/employees/${first.id}`).set(ctx.auth).send({ active: true }).expect(409);
    expect(errorBody.parse(res.body).code).toBe('EMPLOYEE_CODE_TAKEN');
  });

  it('filters by active', async () => {
    const res = employeeListResponse.parse((await ctx.http.get('/employees?active=false').set(ctx.auth)).body);
    expect(res.employees.every((e) => !e.active)).toBe(true);
  });

  it("refuses a support point of another company and hides other companies' employees", async () => {
    const other = await otherCompanyAdmin(ctx.http);
    await ctx.http
      .post('/employees')
      .set(other.auth)
      .send(body({ registration: 'X-1', code: 1 }))
      .expect(404);
    const res = employeeListResponse.parse((await ctx.http.get('/employees').set(other.auth)).body);
    expect(res.employees).toEqual([]);
  });
});
```

- [ ] **Step 2: Run** `pnpm --filter api test -- employees` → FAIL (404 on `/employees/next-code`).

- [ ] **Step 3: Implement the repository**

```ts
const codeTaken = () =>
  new ApiException(409, 'EMPLOYEE_CODE_TAKEN', 'Another active employee already has this code.');
const CODE_KEY = 'employees_company_code_active_key';

  async listByCompany(companyId: string, f: { supportPointId?: string; active?: boolean; q?: string } = {}) {
    const rows = await this.db.query<EmployeeRow>(
      `${SELECT}
       WHERE company_id = $1
         AND ($2::uuid IS NULL OR support_point_id = $2)
         AND ($3::boolean IS NULL OR active = $3)
         AND ($4::text IS NULL OR name ILIKE '%' || $4 || '%' OR registration ILIKE '%' || $4 || '%'
              OR code::text = $4)
       ORDER BY name`,
      [companyId, f.supportPointId ?? null, f.active ?? null, f.q || null],
    );
    return rows.map(toEmployee);
  }

  async findInCompany(id: string, companyId: string): Promise<Employee | null> {
    const row = await this.db.one<EmployeeRow>(`${SELECT} WHERE id = $1 AND company_id = $2`, [id, companyId]);
    return row ? toEmployee(row) : null;
  }

  async create(companyId: string, b: CreateEmployeeBody): Promise<Employee> {
    try {
      const row = await this.db.one<EmployeeRow>(
        `INSERT INTO employees (company_id, support_point_id, name, code, registration, role)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, support_point_id, name, code, registration, role, active`,
        [companyId, b.supportPointId, b.name, b.code, b.registration, b.role ?? null],
      );
      return toEmployee(row!);
    } catch (err) {
      if (isUniqueViolation(err, CODE_KEY)) throw codeTaken();
      if (isUniqueViolation(err, 'employees_company_id_registration_key'))
        throw new ApiException(409, 'BAD_REQUEST', 'Another employee already has this registration.');
      throw err;
    }
  }

  async update(id: string, companyId: string, b: UpdateEmployeeBody): Promise<Employee | null> {
    try {
      const row = await this.db.one<EmployeeRow>(
        `UPDATE employees SET
           support_point_id = COALESCE($3, support_point_id),
           name = COALESCE($4, name),
           code = COALESCE($5, code),
           registration = COALESCE($6, registration),
           role = CASE WHEN $7::boolean THEN $8 ELSE role END,
           active = COALESCE($9, active),
           updated_at = now()
         WHERE id = $1 AND company_id = $2
         RETURNING id, support_point_id, name, code, registration, role, active`,
        [id, companyId, b.supportPointId ?? null, b.name ?? null, b.code ?? null, b.registration ?? null,
         b.role !== undefined, b.role ?? null, b.active ?? null],
      );
      return row ? toEmployee(row) : null;
    } catch (err) {
      if (isUniqueViolation(err, CODE_KEY)) throw codeTaken();
      throw err;
    }
  }

  /** Lowest code not used by an active employee of the company; null when all 10 000 are taken. */
  async nextFreeCode(companyId: string): Promise<number | null> {
    const row = await this.db.one<{ code: number | null }>(
      `SELECT min(c)::int AS code FROM generate_series(0, 9999) AS c
       WHERE NOT EXISTS (SELECT 1 FROM employees e WHERE e.company_id = $1 AND e.active AND e.code = c)`,
      [companyId],
    );
    return row?.code ?? null;
  }

  /** What a device downloads (D3): every active employee of the company. */
  async listActiveByCompany(companyId: string): Promise<Employee[]> {
    const rows = await this.db.query<EmployeeRow>(`${SELECT} WHERE company_id = $1 AND active ORDER BY name`, [companyId]);
    return rows.map(toEmployee);
  }

  /** Employees of the company among `ids` (sync validation; inactive included). */
  async findManyInCompany(companyId: string, ids: string[]): Promise<Map<string, Employee>> {
    const rows = await this.db.query<EmployeeRow>(`${SELECT} WHERE company_id = $1 AND id = ANY($2::uuid[])`, [companyId, ids]);
    return new Map(rows.map((r) => [r.id, toEmployee(r)]));
  }
```

The duplicate registration case reuses `BAD_REQUEST` with 409 on purpose: the contract has no
`EMPLOYEE_REGISTRATION_TAKEN`, and the admin shows the message as is. If the reviewer wants a dedicated code,
add it to the contract in this commit.

- [ ] **Step 4: Implement the controller**

```ts
  @Get('next-code')
  async nextCode(@CurrentAdmin() admin: Admin): Promise<NextEmployeeCodeResponse> {
    return { code: await this.employees.nextFreeCode(admin.companyId) };
  }

  @Get(':id')
  async get(@CurrentAdmin() admin: Admin, @Param('id', ParseUUIDPipe) id: string): Promise<Employee> {
    const e = await this.employees.findInCompany(id, admin.companyId);
    if (!e) throw notFound('Employee not found.');
    return e;
  }

  @Post()
  async create(@CurrentAdmin() admin: Admin, @Body(new ZodValidationPipe(createEmployeeBody)) body: CreateEmployeeBody) {
    await this.requirePoint(body.supportPointId, admin.companyId);
    return this.employees.create(admin.companyId, body);
  }

  @Patch(':id')
  async update(
    @CurrentAdmin() admin: Admin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateEmployeeBody)) body: UpdateEmployeeBody,
  ) {
    if (body.supportPointId) await this.requirePoint(body.supportPointId, admin.companyId);
    const e = await this.employees.update(id, admin.companyId, body);
    if (!e) throw notFound('Employee not found.');
    return e;
  }

  private async requirePoint(id: string, companyId: string) {
    if (!(await this.supportPoints.findInCompany(id, companyId))) throw notFound('Support point not found.');
  }
```

Declare `next-code` **before** `:id`. `EmployeesModule` imports `SupportPointsModule`. Check that
`SupportPointsModule` exports `SupportPointsRepository`, and add the export if it doesn't. `create` returns 201 (Nest default for POST).

- [ ] **Step 5: Run** `pnpm --filter api test` → PASS (all files).
- [ ] **Step 6: Commit** `feat(api): add employee create, update and next free code`

### Task A3: Device registration, pairing, revocation

**Files:**

- Create: `apps/api/src/devices/pairing.ts` (code generation + hashing), `apps/api/src/devices/pairing.controller.ts`
- Modify: `devices.repository.ts`, `devices.service.ts`, `devices.controller.ts`, `devices.module.ts`, `device-auth.guard.ts`
- Test: `apps/api/test/devices.test.ts`

**Interfaces:**

- Consumes: `createDeviceRegistrationBody`, `deviceRegistrationResponse`, `pairDeviceBody`, `pairDeviceResponse`,
  `updateDeviceBody`, `deviceDetailResponse`, `normalizePairingCode`, `formatPairingCode`, `PAIRING_CODE_ALPHABET`.
- Produces: routes in spec §5.2/§5.3; `DevicesRepository.findInCompany(id, companyId)`, `.touch(id, appVersion)`;
  `DeviceRecord` gains `pairedAt: Date | null` (used by A4 flags).

- [ ] **Step 1: Failing tests**

```ts
// apps/api/test/devices.test.ts
import {
  device,
  deviceDetailResponse,
  deviceEmployeesResponse,
  deviceListResponse,
  deviceRegistrationResponse,
  errorBody,
  pairDeviceResponse,
} from '@repo/api-contract';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrap, sql, type TestCtx } from './helpers';

let ctx: TestCtx;
let pointId: string;
beforeAll(async () => {
  ctx = await bootstrap();
  pointId = (await ctx.http.get('/support-points').set(ctx.auth)).body.supportPoints[0].id;
});

async function register(name = 'Gate phone') {
  const res = await ctx.http
    .post('/device-registrations')
    .set(ctx.auth)
    .send({ name, supportPointId: pointId })
    .expect(201);
  return deviceRegistrationResponse.parse(res.body);
}

describe('device registration and pairing', () => {
  it('registers a pending device with a formatted code', async () => {
    const reg = await register();
    expect(reg.device.status).toBe('pending');
    expect(reg.pairingCode).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    const [row] = await sql<{ pairing_code_hash: string }>('SELECT pairing_code_hash FROM devices WHERE id = $1', [
      reg.device.id,
    ]);
    expect(row!.pairing_code_hash).not.toContain(reg.pairingCode.replace('-', ''));
  });

  it('pairs once with the code in any case, then the code is dead', async () => {
    const reg = await register();
    const res = await ctx.http.post('/device/pair').send({ code: reg.pairingCode.toLowerCase() }).expect(200);
    const paired = pairDeviceResponse.parse(res.body);
    expect(paired.device).toMatchObject({ id: reg.device.id, status: 'active' });
    await ctx.http.get('/device/employees').set('Authorization', `Bearer ${paired.deviceToken}`).expect(200);
    const again = await ctx.http.post('/device/pair').send({ code: reg.pairingCode }).expect(400);
    expect(errorBody.parse(again.body).code).toBe('PAIRING_CODE_INVALID');
  });

  it('refuses an expired code', async () => {
    const reg = await register();
    await sql(`UPDATE devices SET pairing_expires_at = now() - interval '1 second' WHERE id = $1`, [reg.device.id]);
    await ctx.http.post('/device/pair').send({ code: reg.pairingCode }).expect(400);
  });

  it('downloads every active employee of the company with codes (D3)', async () => {
    const reg = await register();
    const { deviceToken } = pairDeviceResponse.parse(
      (await ctx.http.post('/device/pair').send({ code: reg.pairingCode })).body,
    );
    const res = deviceEmployeesResponse.parse(
      (await ctx.http.get('/device/employees').set('Authorization', `Bearer ${deviceToken}`)).body,
    );
    expect(res.employees.length).toBeGreaterThanOrEqual(11);
    expect(new Set(res.employees.map((e) => e.supportPointId)).size).toBeGreaterThan(1);
    expect(res.employees.every((e) => typeof e.code === 'number')).toBe(true);
  });

  it('revoke kills the token; a new code re-pairs the same row', async () => {
    const reg = await register();
    const first = pairDeviceResponse.parse((await ctx.http.post('/device/pair').send({ code: reg.pairingCode })).body);
    const revoked = device.parse(
      (await ctx.http.post(`/devices/${reg.device.id}/revoke`).set(ctx.auth).expect(200)).body,
    );
    expect(revoked.status).toBe('revoked');
    const denied = await ctx.http
      .get('/device/employees')
      .set('Authorization', `Bearer ${first.deviceToken}`)
      .expect(401);
    expect(errorBody.parse(denied.body).code).toBe('DEVICE_REVOKED');
    const code = deviceRegistrationResponse.parse(
      (await ctx.http.post(`/devices/${reg.device.id}/pairing-code`).set(ctx.auth).expect(201)).body,
    );
    const second = pairDeviceResponse.parse(
      (await ctx.http.post('/device/pair').send({ code: code.pairingCode })).body,
    );
    expect(second.device.id).toBe(reg.device.id);
    expect(second.device.status).toBe('active');
  });

  it('lists revoked devices too and shows detail; rename and move', async () => {
    const reg = await register('Old');
    await ctx.http.post(`/devices/${reg.device.id}/revoke`).set(ctx.auth).expect(200);
    const list = deviceListResponse.parse((await ctx.http.get('/devices').set(ctx.auth)).body);
    expect(list.devices.find((d) => d.id === reg.device.id)?.status).toBe('revoked');
    const points = (await ctx.http.get('/support-points').set(ctx.auth)).body.supportPoints;
    const moved = device.parse(
      (
        await ctx.http
          .patch(`/devices/${reg.device.id}`)
          .set(ctx.auth)
          .send({ name: 'New', supportPointId: points[1].id })
          .expect(200)
      ).body,
    );
    expect(moved).toMatchObject({ name: 'New', supportPointId: points[1].id });
    deviceDetailResponse.parse((await ctx.http.get(`/devices/${reg.device.id}`).set(ctx.auth).expect(200)).body);
  });

  it('rate-limits pairing attempts per IP', async () => {
    const codes = Array.from({ length: 6 }, () => ctx.http.post('/device/pair').send({ code: 'AAAA-AAAA' }));
    const statuses = (await Promise.all(codes)).map((r) => r.status);
    expect(statuses).toContain(429);
  });
});
```

The rate-limit test must run last in the file (it poisons the IP's window). Or reset the limiters through
`app.get(PAIR_FAILURE_LIMITER).reset()` in a `beforeEach`.

- [ ] **Step 2: Run** `pnpm --filter api test -- devices` → FAIL (404 on `/device-registrations`).

- [ ] **Step 3: `pairing.ts`**

```ts
import { createHash, randomInt } from 'node:crypto';
import { PAIRING_CODE_ALPHABET, PAIRING_CODE_LENGTH } from '@repo/api-contract';

export const PAIRING_TTL_MS = 15 * 60_000;

/** A fresh code, normalized (no dash). ~40 bits; single use, 15 min, rate-limited. */
export function newPairingCode(): string {
  let s = '';
  for (let i = 0; i < PAIRING_CODE_LENGTH; i++) s += PAIRING_CODE_ALPHABET[randomInt(PAIRING_CODE_ALPHABET.length)];
  return s;
}

export const hashPairingCode = (normalized: string) => createHash('sha256').update(normalized).digest('hex');
```

- [ ] **Step 4: Repository methods** (all scoped by company where an admin calls them)

```ts
  async findInCompany(id: string, companyId: string): Promise<DeviceRecord | null> {
    const row = await this.db.one<DeviceRow>(`SELECT ${COLUMNS} FROM devices d WHERE d.id = $1 AND d.company_id = $2`, [id, companyId]);
    return row ? toRecord(row) : null;
  }

  async register(input: { companyId: string; supportPointId: string; name: string; adminId: string; codeHash: string; expiresAt: Date }) {
    const row = await this.db.one<{ id: string }>(
      `INSERT INTO devices (company_id, support_point_id, name, assigned_by, pairing_code_hash, pairing_expires_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [input.companyId, input.supportPointId, input.name, input.adminId, input.codeHash, input.expiresAt],
    );
    return (await this.findById(row!.id))!;
  }

  async setPairingCode(id: string, companyId: string, codeHash: string, expiresAt: Date) {
    const row = await this.db.one<{ id: string }>(
      `UPDATE devices SET pairing_code_hash = $3, pairing_expires_at = $4, updated_at = now()
       WHERE id = $1 AND company_id = $2 RETURNING id`,
      [id, companyId, codeHash, expiresAt],
    );
    return row ? this.findById(row.id) : null;
  }

  /** Claims a pairing code atomically: single use; bumps token_version so any previous phone stops working. */
  async claimPairingCode(codeHash: string): Promise<DeviceRecord | null> {
    const row = await this.db.one<{ id: string }>(
      `UPDATE devices SET pairing_code_hash = NULL, pairing_expires_at = NULL, paired_at = now(),
              revoked_at = NULL, revoked_by = NULL, token_version = token_version + 1, updated_at = now()
       WHERE pairing_code_hash = $1 AND pairing_expires_at > now() RETURNING id`,
      [codeHash],
    );
    return row ? this.findById(row.id) : null;
  }

  async revoke(id: string, companyId: string, adminId: string) {
    const row = await this.db.one<{ id: string }>(
      `UPDATE devices SET revoked_at = COALESCE(revoked_at, now()), revoked_by = $3, pairing_code_hash = NULL,
              pairing_expires_at = NULL, token_version = token_version + 1, updated_at = now()
       WHERE id = $1 AND company_id = $2 RETURNING id`,
      [id, companyId, adminId],
    );
    return row ? this.findById(row.id) : null;
  }

  async update(id: string, companyId: string, b: { name?: string; supportPointId?: string }) {
    const row = await this.db.one<{ id: string }>(
      `UPDATE devices SET name = COALESCE($3, name), support_point_id = COALESCE($4, support_point_id), updated_at = now()
       WHERE id = $1 AND company_id = $2 RETURNING id`,
      [id, companyId, b.name ?? null, b.supportPointId ?? null],
    );
    return row ? this.findById(row.id) : null;
  }

  async touch(id: string, appVersion: string | null): Promise<void> {
    await this.db.query(`UPDATE devices SET last_seen_at = now(), app_version = COALESCE($2, app_version) WHERE id = $1`, [id, appVersion]);
  }
```

`listByCompany` drops `AND revoked_at IS NULL` and orders by `revoked_at IS NOT NULL, name`. `DeviceRecord` gets
`pairedAt: r.paired_at`. `touchLastSeen` is replaced by `touch`.

- [ ] **Step 5: Service + controllers**

`devices.service.ts` additions:

```ts
  async register(admin: Admin, body: CreateDeviceRegistrationBody): Promise<DeviceRegistrationResponse> {
    await this.requireActivePoint(body.supportPointId, admin.companyId);
    const code = newPairingCode();
    const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);
    const record = await this.devices.register({ companyId: admin.companyId, supportPointId: body.supportPointId,
      name: body.name, adminId: admin.id, codeHash: hashPairingCode(code), expiresAt });
    return { device: record.device, pairingCode: formatPairingCode(code), pairingExpiresAt: expiresAt.toISOString() };
  }

  async newPairingCode(admin: Admin, id: string): Promise<DeviceRegistrationResponse> {
    const code = newPairingCode();
    const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);
    const record = await this.devices.setPairingCode(id, admin.companyId, hashPairingCode(code), expiresAt);
    if (!record) throw notFound('Device not found.');
    return { device: record.device, pairingCode: formatPairingCode(code), pairingExpiresAt: expiresAt.toISOString() };
  }

  async pair(code: string): Promise<PairDeviceResponse> {
    const normalized = normalizePairingCode(code);
    const record = normalized ? await this.devices.claimPairingCode(hashPairingCode(normalized)) : null;
    if (!record) throw new ApiException(400, 'PAIRING_CODE_INVALID', 'This code is not valid. Ask the admin for a new one.');
    const supportPoint = (await this.supportPoints.findById(record.device.supportPointId))!;
    const payload: DeviceTokenPayload = { typ: 'device', sub: record.device.id, ver: record.tokenVersion };
    return { device: record.device, supportPoint, deviceToken: await this.jwt.signAsync(payload) };
  }
```

plus `revoke`, `update` (checks the target point is in the company), `detail` (device + its point), each throwing
`notFound('Device not found.')` on null. `employeesFor` now calls `this.employees.listActiveByCompany(record.companyId)`.

`pairing.controller.ts`:

```ts
@Controller('device')
export class PairingController {
  constructor(
    private readonly devices: DevicesService,
    @Inject(PAIR_IP_LIMITER) private readonly ipLimiter: RateLimiter,
    @Inject(PAIR_FAILURE_LIMITER) private readonly failureLimiter: RateLimiter,
  ) {}

  /** Public: the phone trades a one-time code for its device token. 400 PAIRING_CODE_INVALID · 429 RATE_LIMITED */
  @Post('pair')
  @HttpCode(200)
  async pair(@Req() req: Request, @Body(new ZodValidationPipe(pairDeviceBody)) body: PairDeviceBody) {
    const ip = req.ip ?? 'unknown';
    const gate = this.ipLimiter.hit(ip);
    if (!gate.allowed || this.failureLimiter.peek(ip) >= this.failureLimiter.limit) {
      throw new ApiException(429, 'RATE_LIMITED', `Too many attempts. Try again in ${gate.resetSeconds} s.`);
    }
    try {
      return await this.devices.pair(body.code);
    } catch (err) {
      if (err instanceof ApiException && err.code === 'PAIRING_CODE_INVALID') this.failureLimiter.hit(ip);
      throw err;
    }
  }
}
```

Add `peek(key): number` to `RateLimiter` (current count in the live window, 0 if none) with a unit test in
`apps/api/test/setup-units.test.ts`. Providers in `devices.module.ts`:
`{ provide: PAIR_IP_LIMITER, useFactory: () => new RateLimiter(10, 60_000) }`,
`{ provide: PAIR_FAILURE_LIMITER, useFactory: () => new RateLimiter(5, 15 * 60_000) }`, with the tokens exported from
`pairing.controller.ts`.

`devices.controller.ts` additions (admin guard on each): `POST device-registrations` (201), `GET devices/:id`,
`PATCH devices/:id`, `POST devices/:id/revoke` (`@HttpCode(200)`), `POST devices/:id/pairing-code` (201), each one
line calling the service with `ParseUUIDPipe` on `id`.

`DeviceAuthGuard`: after the version check, `await this.devices.touch(record.device.id, header(req, 'x-app-version'))`
where `header` returns the string or null. Remove the `touchLastSeen` call from `employeesFor`.

- [ ] **Step 6: Run** `pnpm --filter api test` → PASS, including the stage-1 assignment tests.
- [ ] **Step 7: Commit** `feat(api): register devices in the admin and pair phones by code`

### Task A4: Sync batch upload

**Files:**

- Create: `apps/api/src/sync/flags.ts`, `sync.repository.ts`, `sync.service.ts`, `sync.controller.ts`, `sync.module.ts`
- Modify: `apps/api/src/app.module.ts` (import `SyncModule`), `devices.module.ts` (export `DeviceAuthGuard`,
  `DevicesRepository`)
- Test: `apps/api/test/sync-flags.test.ts` (pure), `apps/api/test/sync.test.ts` (integration)

**Interfaces:**

- Consumes: `syncBatchBody`, `syncBatchResponse`, `TimeEntryFlag`, `DeviceRecord` (with `pairedAt`),
  `EmployeesRepository.findManyInCompany`.
- Produces: `computeFlags(...)` (below); `SyncRepository` with `findBatch`, `insertBatch`, `insertItems`,
  `insertEntry`, `findEntry`, `lastEntryOfDevice`, `itemsOf`; route `POST /device/sync-batches`.

- [ ] **Step 1: Failing unit tests for flags**

```ts
// apps/api/test/sync-flags.test.ts
import { describe, expect, it } from 'vitest';
import { computeFlags, SKEW_LIMIT_MS } from '../src/sync/flags';

const received = new Date('2026-12-18T12:00:00Z');
const at = (iso: string, sequence: number, typed = 1, current: number | null = 1) => ({
  recordedAt: new Date(iso),
  sequence,
  typedCode: typed,
  currentCode: current,
});
const base = { receivedAt: received, skewMs: 0, pairedAt: new Date('2026-12-01T00:00:00Z'), lastStored: null };

describe('computeFlags', () => {
  it('flags nothing for a normal batch', () => {
    expect(computeFlags({ ...base, entries: [at('2026-12-18T11:00:00Z', 1), at('2026-12-18T11:30:00Z', 2)] })).toEqual([
      [],
      [],
    ]);
  });
  it('flags clock_skew on every entry when the batch skew is over the limit', () => {
    expect(computeFlags({ ...base, skewMs: SKEW_LIMIT_MS + 1, entries: [at('2026-12-18T11:00:00Z', 1)] })[0]).toContain(
      'clock_skew',
    );
  });
  it('flags future entries', () => {
    expect(computeFlags({ ...base, entries: [at('2026-12-18T12:06:00Z', 1)] })[0]).toContain('future');
  });
  it('flags clock_rewind when time goes back more than a minute in sequence order', () => {
    const f = computeFlags({ ...base, entries: [at('2026-12-18T11:00:00Z', 1), at('2026-12-18T10:58:00Z', 2)] });
    expect(f[1]).toContain('clock_rewind');
    expect(f[0]).not.toContain('clock_rewind');
  });
  it('compares the first entry with the last stored one', () => {
    const f = computeFlags({
      ...base,
      lastStored: { recordedAt: new Date('2026-12-18T11:00:00Z'), sequence: 9 },
      entries: [at('2026-12-18T10:00:00Z', 10)],
    });
    expect(f[0]).toContain('clock_rewind');
  });
  it('flags before_registration and code_changed', () => {
    const f = computeFlags({ ...base, entries: [at('2026-11-30T00:00:00Z', 1, 5, 6)] });
    expect(f[0]).toEqual(expect.arrayContaining(['before_registration', 'code_changed']));
  });
});
```

- [ ] **Step 2: Run** `pnpm --filter api test -- sync-flags` → FAIL (module missing).

- [ ] **Step 3: `flags.ts`**

```ts
import type { TimeEntryFlag } from '@repo/api-contract';

export const SKEW_LIMIT_MS = 5 * 60_000;
export const FUTURE_LIMIT_MS = 5 * 60_000;
export const REWIND_LIMIT_MS = 60_000;
export const REGISTRATION_SLACK_MS = 5 * 60_000;

export interface FlagInput {
  receivedAt: Date;
  skewMs: number;
  pairedAt: Date | null;
  /** The device's latest stored entry (highest sequence), if any. */
  lastStored: { recordedAt: Date; sequence: number } | null;
  /** In upload order; `currentCode` null when the employee is unknown (the entry will be rejected anyway). */
  entries: { recordedAt: Date; sequence: number; typedCode: number; currentCode: number | null }[];
}

/** Flags per entry, same order as `entries`. Never decides acceptance: clocks are reported, not judged. */
export function computeFlags(input: FlagInput): TimeEntryFlag[][] {
  const flags = input.entries.map(() => new Set<TimeEntryFlag>());
  const skewed = Math.abs(input.skewMs) > SKEW_LIMIT_MS;
  input.entries.forEach((e, i) => {
    const f = flags[i]!;
    if (skewed) f.add('clock_skew');
    if (e.recordedAt.getTime() > input.receivedAt.getTime() + FUTURE_LIMIT_MS) f.add('future');
    if (input.pairedAt && e.recordedAt.getTime() < input.pairedAt.getTime() - REGISTRATION_SLACK_MS)
      f.add('before_registration');
    if (e.currentCode !== null && e.currentCode !== e.typedCode) f.add('code_changed');
  });
  // Rewind: walk entries by sequence; the previous one is the last stored entry when its sequence is lower.
  const order = input.entries.map((e, i) => ({ e, i })).sort((a, b) => a.e.sequence - b.e.sequence);
  let prev = input.lastStored;
  for (const { e, i } of order) {
    if (prev && e.sequence > prev.sequence && e.recordedAt.getTime() < prev.recordedAt.getTime() - REWIND_LIMIT_MS) {
      flags[i]!.add('clock_rewind');
    }
    prev = { recordedAt: e.recordedAt, sequence: e.sequence };
  }
  return flags.map((s) => [...s]);
}
```

- [ ] **Step 4: Run** `pnpm --filter api test -- sync-flags` → PASS.

- [ ] **Step 5: Failing integration tests**

```ts
// apps/api/test/sync.test.ts
import { errorBody, pairDeviceResponse, syncBatchResponse, deviceRegistrationResponse } from '@repo/api-contract';
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrap, otherCompanyAdmin, sql, type TestCtx } from './helpers';

let ctx: TestCtx;
let token: string;
let deviceId: string;
let pointId: string;
let employee: { id: string; code: number };

async function pairNew(auth = ctx.auth, point = pointId) {
  const reg = deviceRegistrationResponse.parse(
    (await ctx.http.post('/device-registrations').set(auth).send({ name: 'Phone', supportPointId: point })).body,
  );
  return pairDeviceResponse.parse((await ctx.http.post('/device/pair').send({ code: reg.pairingCode })).body);
}

const entry = (over: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  employeeId: employee.id,
  employeeCode: employee.code,
  supportPointId: pointId,
  recordedDeviceId: deviceId,
  recordedAt: new Date().toISOString(),
  tzOffsetMinutes: -180,
  sequence: 1,
  ...over,
});
const batch = (entries: unknown[], over: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  sentAt: new Date().toISOString(),
  queueSize: 0,
  entries,
  ...over,
});
const send = (body: unknown, t = token) =>
  ctx.http
    .post('/device/sync-batches')
    .set('Authorization', `Bearer ${t}`)
    .set('X-App-Version', 'ios/0.2.0+5')
    .send(body);

beforeAll(async () => {
  ctx = await bootstrap();
  pointId = (await ctx.http.get('/support-points').set(ctx.auth)).body.supportPoints[0].id;
  employee = (await ctx.http.get('/employees').set(ctx.auth)).body.employees[0];
  const paired = await pairNew();
  token = paired.deviceToken;
  deviceId = paired.device.id;
});

describe('POST /device/sync-batches', () => {
  it('accepts entries and stores batch, items and entries', async () => {
    const body = batch([entry(), entry({ sequence: 2 })], { queueSize: 3 });
    const res = syncBatchResponse.parse((await send(body).expect(200)).body);
    expect(res).toMatchObject({
      batchId: body.id,
      replayed: false,
      counts: { accepted: 2, duplicate: 0, rejected: 0 },
    });
    const [b] = await sql<{ queue_size: number; app_version: string }>(
      'SELECT queue_size, app_version FROM sync_batches WHERE id = $1',
      [body.id],
    );
    expect(b).toEqual({ queue_size: 3, app_version: 'ios/0.2.0+5' });
    expect(await sql('SELECT 1 FROM time_entries WHERE batch_id = $1', [body.id])).toHaveLength(2);
    expect(await sql('SELECT 1 FROM sync_batch_items WHERE batch_id = $1', [body.id])).toHaveLength(2);
  });

  it('replays the same batch id without writing anything', async () => {
    const body = batch([entry()]);
    await send(body).expect(200);
    const again = syncBatchResponse.parse((await send(body).expect(200)).body);
    expect(again.replayed).toBe(true);
    expect(again.counts.accepted).toBe(1);
    expect(await sql('SELECT 1 FROM time_entries WHERE id = $1', [body.entries[0]!.id])).toHaveLength(1);
  });

  it('answers duplicate for an entry already stored by another batch', async () => {
    const e = entry();
    await send(batch([e])).expect(200);
    const res = syncBatchResponse.parse((await send(batch([e])).expect(200)).body);
    expect(res.results[0]).toEqual({ id: e.id, status: 'duplicate', reason: null });
  });

  it('rejects ID_CONFLICT when the id exists with different contents', async () => {
    const e = entry();
    await send(batch([e])).expect(200);
    const res = syncBatchResponse.parse((await send(batch([{ ...e, recordedAt: '2026-01-01T00:00:00Z' }]))).body);
    expect(res.results[0]!.reason).toBe('ID_CONFLICT');
  });

  it("rejects another company's employee and point, accepts the rest", async () => {
    const other = await otherCompanyAdmin(ctx.http);
    const res = syncBatchResponse.parse(
      (
        await send(
          batch([
            entry(),
            entry({ employeeId: randomUUID(), sequence: 2 }),
            entry({ supportPointId: other.pointId, sequence: 3 }),
          ]),
        )
      ).body,
    );
    expect(res.results.map((r) => r.reason)).toEqual([null, 'EMPLOYEE_NOT_FOUND', 'SUPPORT_POINT_NOT_FOUND']);
    expect(res.counts).toEqual({ accepted: 1, duplicate: 0, rejected: 2 });
  });

  it('stores clock flags and the skew', async () => {
    const body = batch([entry({ recordedAt: new Date(Date.now() + 10 * 60_000).toISOString() })], {
      sentAt: new Date(Date.now() - 20 * 60_000).toISOString(),
    });
    const res = syncBatchResponse.parse((await send(body)).body);
    expect(res.clockSkewMs).toBeGreaterThan(19 * 60_000);
    const [row] = await sql<{ flags: string[] }>('SELECT flags FROM time_entries WHERE id = $1', [body.entries[0]!.id]);
    expect(row!.flags).toEqual(expect.arrayContaining(['clock_skew', 'future']));
  });

  it('accepts an entry recorded under a previous registration of the phone', async () => {
    const res = syncBatchResponse.parse((await send(batch([entry({ recordedDeviceId: randomUUID() })]))).body);
    expect(res.counts.accepted).toBe(1);
  });

  it('accepts a full batch of 200 and refuses 201', async () => {
    const full = Array.from({ length: 200 }, (_, i) => entry({ sequence: 1000 + i }));
    await send(batch(full)).expect(200);
    await send(batch([...full.map((e) => ({ ...e, id: randomUUID() })), entry()])).expect(400);
  });

  it('refuses a revoked device and keeps nothing', async () => {
    const paired = await pairNew();
    await ctx.http.post(`/devices/${paired.device.id}/revoke`).set(ctx.auth).expect(200);
    const res = await send(batch([entry()]), paired.deviceToken).expect(401);
    expect(errorBody.parse(res.body).code).toBe('DEVICE_REVOKED');
  });

  it('refuses with 409 a batch id that belongs to another company', async () => {
    const other = await otherCompanyAdmin(ctx.http);
    const otherPhone = await pairNew(other.auth, other.pointId);
    const body = batch([entry()]);
    await send(body).expect(200);
    const res = await send({ ...body, entries: [entry({ id: randomUUID() })] }, otherPhone.deviceToken).expect(409);
    expect(errorBody.parse(res.body).code).toBe('BATCH_ID_CONFLICT');
  });

  it('serializes two concurrent sends of the same batch', async () => {
    const body = batch([entry()]);
    const [a, b] = await Promise.all([send(body), send(body)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect([a.body.replayed, b.body.replayed].sort()).toEqual([false, true]);
  });
});
```

- [ ] **Step 6: Run** `pnpm --filter api test -- sync.test` → FAIL (404).

- [ ] **Step 7: `sync.repository.ts`** (methods take a `PoolClient` because everything runs in one transaction)

```ts
import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { SyncItemStatus, TimeEntryFlag, TimeEntryUpload } from '@repo/api-contract';

export interface BatchRow {
  id: string;
  company_id: string;
  device_id: string;
  support_point_id: string;
  device_sent_at: Date;
  received_at: Date;
  clock_skew_ms: string;
  entry_count: number;
  accepted_count: number;
  duplicate_count: number;
  rejected_count: number;
  queue_size: number;
  app_version: string | null;
}

@Injectable()
export class SyncRepository {
  async findBatch(tx: PoolClient, id: string): Promise<BatchRow | null> {
    return (await tx.query<BatchRow>('SELECT * FROM sync_batches WHERE id = $1', [id])).rows[0] ?? null;
  }

  async lastEntryOfDevice(tx: PoolClient, deviceId: string) {
    const r = await tx.query<{ recorded_at: Date; device_sequence: string }>(
      `SELECT recorded_at, device_sequence FROM time_entries WHERE device_id = $1 ORDER BY device_sequence DESC LIMIT 1`,
      [deviceId],
    );
    const row = r.rows[0];
    return row ? { recordedAt: row.recorded_at, sequence: Number(row.device_sequence) } : null;
  }

  async findEntry(tx: PoolClient, id: string) {
    return (
      (
        await tx.query<{ company_id: string; employee_id: string; recorded_at: Date }>(
          'SELECT company_id, employee_id, recorded_at FROM time_entries WHERE id = $1',
          [id],
        )
      ).rows[0] ?? null
    );
  }

  async pointIdsInCompany(tx: PoolClient, companyId: string, ids: string[]): Promise<Set<string>> {
    const r = await tx.query<{ id: string }>(
      'SELECT id FROM support_points WHERE company_id = $1 AND id = ANY($2::uuid[])',
      [companyId, ids],
    );
    return new Set(r.rows.map((x) => x.id));
  }

  async insertBatch(tx: PoolClient, b: Omit<BatchRow, 'received_at'> & { received_at: Date }) {
    await tx.query(
      `INSERT INTO sync_batches (id, company_id, device_id, support_point_id, device_sent_at, received_at, clock_skew_ms,
         entry_count, accepted_count, duplicate_count, rejected_count, queue_size, app_version)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        b.id,
        b.company_id,
        b.device_id,
        b.support_point_id,
        b.device_sent_at,
        b.received_at,
        b.clock_skew_ms,
        b.entry_count,
        b.accepted_count,
        b.duplicate_count,
        b.rejected_count,
        b.queue_size,
        b.app_version,
      ],
    );
  }

  /** Inserts the entry unless the id exists; true when inserted. */
  async insertEntry(
    tx: PoolClient,
    e: TimeEntryUpload & { companyId: string; deviceId: string; batchId: string; flags: TimeEntryFlag[] },
  ) {
    const r = await tx.query(
      `INSERT INTO time_entries (id, company_id, employee_id, employee_code, support_point_id, device_id,
         recorded_device_id, batch_id, recorded_at, tz_offset_minutes, device_sequence, flags)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [
        e.id,
        e.companyId,
        e.employeeId,
        e.employeeCode,
        e.supportPointId,
        e.deviceId,
        e.recordedDeviceId,
        e.batchId,
        e.recordedAt,
        e.tzOffsetMinutes,
        e.sequence,
        e.flags,
      ],
    );
    return r.rowCount === 1;
  }

  async insertItems(
    tx: PoolClient,
    batchId: string,
    items: { entry: TimeEntryUpload; position: number; status: SyncItemStatus; reason: string | null }[],
  ) {
    for (const it of items) {
      await tx.query(
        `INSERT INTO sync_batch_items (batch_id, entry_id, position, status, reason, payload) VALUES ($1,$2,$3,$4,$5,$6)`,
        [batchId, it.entry.id, it.position, it.status, it.reason, JSON.stringify(it.entry)],
      );
    }
  }

  async itemsOf(tx: PoolClient, batchId: string) {
    return (
      await tx.query<{ entry_id: string; status: SyncItemStatus; reason: string | null }>(
        'SELECT entry_id, status, reason FROM sync_batch_items WHERE batch_id = $1 ORDER BY position',
        [batchId],
      )
    ).rows;
  }

  async markDeviceSynced(tx: PoolClient, deviceId: string) {
    await tx.query('UPDATE devices SET last_sync_at = now() WHERE id = $1', [deviceId]);
  }
}
```

The `insertItems` loop does at most 200 inserts per batch. That is fine at this volume. A multi-row `INSERT … SELECT
FROM unnest(…)` can come later if the profile shows it.

- [ ] **Step 8: `sync.service.ts`**

```ts
@Injectable()
export class SyncService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repo: SyncRepository,
    private readonly employees: EmployeesRepository,
  ) {}

  async upload(record: DeviceRecord, body: SyncBatchBody, appVersion: string | null): Promise<SyncBatchResponse> {
    return this.db.transaction(async (tx) => {
      // Two sends of the same batch wait for each other; the second sees the first's rows.
      await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [body.id]);
      const existing = await this.repo.findBatch(tx, body.id);
      if (existing) {
        if (existing.company_id !== record.companyId) {
          throw new ApiException(409, 'BATCH_ID_CONFLICT', 'This batch id is already in use.');
        }
        return this.toResponse(existing, await this.repo.itemsOf(tx, body.id), true);
      }

      const receivedAt = (await tx.query<{ now: Date }>('SELECT now() AS now')).rows[0]!.now;
      const skewMs = receivedAt.getTime() - new Date(body.sentAt).getTime();
      const employees = await this.employees.findManyInCompany(
        record.companyId,
        body.entries.map((e) => e.employeeId),
      );
      const points = await this.repo.pointIdsInCompany(
        tx,
        record.companyId,
        body.entries.map((e) => e.supportPointId),
      );
      const flags = computeFlags({
        receivedAt,
        skewMs,
        pairedAt: record.pairedAt,
        lastStored: await this.repo.lastEntryOfDevice(tx, record.device.id),
        entries: body.entries.map((e) => ({
          recordedAt: new Date(e.recordedAt),
          sequence: e.sequence,
          typedCode: e.employeeCode,
          currentCode: employees.get(e.employeeId)?.code ?? null,
        })),
      });

      // The batch row goes first: time_entries.batch_id references it. Counts are fixed up at the end.
      await this.repo.insertBatch(tx, {
        id: body.id,
        company_id: record.companyId,
        device_id: record.device.id,
        support_point_id: record.device.supportPointId,
        device_sent_at: new Date(body.sentAt),
        received_at: receivedAt,
        clock_skew_ms: String(skewMs),
        entry_count: body.entries.length,
        accepted_count: 0,
        duplicate_count: 0,
        rejected_count: 0,
        queue_size: body.queueSize,
        app_version: appVersion,
      });

      const items = [];
      for (const [position, e] of body.entries.entries()) {
        let status: SyncItemStatus = 'accepted';
        let reason: string | null = null;
        if (!employees.has(e.employeeId)) [status, reason] = ['rejected', 'EMPLOYEE_NOT_FOUND'];
        else if (!points.has(e.supportPointId)) [status, reason] = ['rejected', 'SUPPORT_POINT_NOT_FOUND'];
        else if (
          !(await this.repo.insertEntry(tx, {
            ...e,
            companyId: record.companyId,
            deviceId: record.device.id,
            batchId: body.id,
            flags: flags[position]!,
          }))
        ) {
          const stored = await this.repo.findEntry(tx, e.id);
          const same =
            stored &&
            stored.company_id === record.companyId &&
            stored.employee_id === e.employeeId &&
            stored.recorded_at.getTime() === new Date(e.recordedAt).getTime();
          [status, reason] = same ? ['duplicate', null] : ['rejected', 'ID_CONFLICT'];
        }
        items.push({ entry: e, position, status, reason });
      }
      await this.repo.insertItems(tx, body.id, items);
      const count = (s: SyncItemStatus) => items.filter((i) => i.status === s).length;
      await tx.query(
        'UPDATE sync_batches SET accepted_count = $2, duplicate_count = $3, rejected_count = $4 WHERE id = $1',
        [body.id, count('accepted'), count('duplicate'), count('rejected')],
      );
      await this.repo.markDeviceSynced(tx, record.device.id);
      return {
        batchId: body.id,
        receivedAt: receivedAt.toISOString(),
        clockSkewMs: skewMs,
        replayed: false,
        results: items.map((i) => ({ id: i.entry.id, status: i.status, reason: i.reason })),
        counts: { accepted: count('accepted'), duplicate: count('duplicate'), rejected: count('rejected') },
      };
    });
  }

  private toResponse(
    b: BatchRow,
    items: { entry_id: string; status: SyncItemStatus; reason: string | null }[],
    replayed: boolean,
  ): SyncBatchResponse {
    return {
      batchId: b.id,
      receivedAt: b.received_at.toISOString(),
      clockSkewMs: Number(b.clock_skew_ms),
      replayed,
      results: items.map((i) => ({ id: i.entry_id, status: i.status, reason: i.reason })),
      counts: { accepted: b.accepted_count, duplicate: b.duplicate_count, rejected: b.rejected_count },
    };
  }
}
```

`employees.findManyInCompany` uses the pool, not `tx`. That is acceptable because employees are not written in this
transaction. `pointIdsInCompany` uses `tx` so the reads are consistent.

`sync.controller.ts`:

```ts
@Controller()
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  /** The phone uploads a batch (device token). Same id again → stored result, `replayed: true`. */
  @Post('device/sync-batches')
  @HttpCode(200)
  @UseGuards(DeviceAuthGuard)
  upload(@Req() req: DeviceRequest, @Body(new ZodValidationPipe(syncBatchBody)) body: SyncBatchBody) {
    const v = req.headers['x-app-version'];
    return this.sync.upload(req.device, body, typeof v === 'string' ? v.slice(0, 64) : null);
  }
}
```

`SyncModule` imports `DevicesModule` (for the guard and its repository) and `EmployeesModule`, and provides
`SyncRepository` and `SyncService`.

- [ ] **Step 9: Run** `pnpm --filter api test` → PASS.
- [ ] **Step 10: Commit** `feat(api): accept idempotent time entry batches from devices`

### Task A5: Admin reads of syncs

**Files:**

- Modify: `sync.repository.ts` (pool-based reads), `sync.controller.ts`, `sync.service.ts`
- Test: extend `apps/api/test/sync.test.ts`

**Interfaces:**

- Consumes: `syncBatchListQuery`, `syncBatchListResponse`, `syncBatchDetailResponse`.
- Produces: `GET /devices/:id/sync-batches`, `GET /sync-batches/:id`.

- [ ] **Step 1: Failing tests** (append to `sync.test.ts`)

```ts
describe('admin sync reads', () => {
  it('lists batches newest first with keyset pagination', async () => {
    for (let i = 0; i < 3; i++) await send(batch([entry({ sequence: 5000 + i })])).expect(200);
    const page1 = syncBatchListResponse.parse(
      (await ctx.http.get(`/devices/${deviceId}/sync-batches?limit=2`).set(ctx.auth).expect(200)).body,
    );
    expect(page1.batches).toHaveLength(2);
    expect(page1.nextBefore).not.toBeNull();
    const page2 = syncBatchListResponse.parse(
      (
        await ctx.http
          .get(`/devices/${deviceId}/sync-batches?limit=2&before=${encodeURIComponent(page1.nextBefore!)}`)
          .set(ctx.auth)
      ).body,
    );
    expect(page2.batches[0]!.receivedAt < page1.batches[1]!.receivedAt).toBe(true);
  });

  it('shows the items of a batch with employee name, status and flags', async () => {
    const body = batch([entry(), entry({ employeeId: randomUUID(), sequence: 2 })]);
    await send(body).expect(200);
    const detail = syncBatchDetailResponse.parse(
      (await ctx.http.get(`/sync-batches/${body.id}`).set(ctx.auth).expect(200)).body,
    );
    expect(detail.items.map((i) => i.status)).toEqual(['accepted', 'rejected']);
    expect(detail.items[0]!.employeeName).toBeTruthy();
    expect(detail.items[1]!.employeeName).toBeNull();
    expect(detail.device.id).toBe(deviceId);
  });

  it('hides batches from another company', async () => {
    const other = await otherCompanyAdmin(ctx.http);
    const body = batch([entry()]);
    await send(body).expect(200);
    await ctx.http.get(`/sync-batches/${body.id}`).set(other.auth).expect(404);
    await ctx.http.get(`/devices/${deviceId}/sync-batches`).set(other.auth).expect(404);
  });
});
```

Keyset ties: two batches can share `received_at` (same transaction timestamp is impossible across requests, but
microsecond ties are possible). The cursor is `received_at` only; the test sends sequentially. If ties ever show
up, extend the cursor to `(received_at, id)`; that is not needed now.

- [ ] **Step 2: Run** → FAIL (404).

- [ ] **Step 3: Implement**

Repository (uses `DatabaseService`, injected in the constructor):

```ts
  async listByDevice(deviceId: string, companyId: string, before: string | null, limit: number) {
    return this.db.query<BatchRow>(
      `SELECT * FROM sync_batches WHERE device_id = $1 AND company_id = $2
         AND ($3::timestamptz IS NULL OR received_at < $3)
       ORDER BY received_at DESC LIMIT $4`,
      [deviceId, companyId, before, limit + 1],
    );
  }

  async findBatchInCompany(id: string, companyId: string) {
    return this.db.one<BatchRow>('SELECT * FROM sync_batches WHERE id = $1 AND company_id = $2', [id, companyId]);
  }

  async detailItems(batchId: string, companyId: string) {
    return this.db.query<{
      entry_id: string; position: number; status: SyncItemStatus; reason: string | null; payload: TimeEntryUpload;
      employee_id: string | null; employee_name: string | null; flags: TimeEntryFlag[] | null;
    }>(
      `SELECT i.entry_id, i.position, i.status, i.reason, i.payload,
              e.id AS employee_id, e.name AS employee_name,
              CASE WHEN i.status = 'rejected' THEN NULL ELSE te.flags END AS flags
       FROM sync_batch_items i
       LEFT JOIN employees e ON e.id = (i.payload->>'employeeId')::uuid AND e.company_id = $2
       LEFT JOIN time_entries te ON te.id = i.entry_id AND te.company_id = $2
       WHERE i.batch_id = $1
       ORDER BY i.position`,
      [batchId, companyId],
    );
  }
```

Service: `list(admin, deviceId, query)` checks the device with `DevicesRepository.findInCompany` (404 otherwise),
slices `limit + 1` rows into `batches` and sets `nextBefore` to the last returned `receivedAt` when there were more.
`detail(admin, id)` loads the batch (404), the device (`findById`), its point (`SupportPointsRepository.findById` of
`batch.support_point_id`) and maps items to `syncBatchItem` (`employeeCode`, `supportPointId`, `recordedDeviceId`,
`recordedAt`, `tzOffsetMinutes` from `payload`; `flags ?? []`). A shared `toSyncBatch(row: BatchRow): SyncBatch`
mapper serves both.

Controller: two `@Get` routes with `AdminAuthGuard`, `ParseUUIDPipe` and `ZodValidationPipe(syncBatchListQuery)` on
the query. `SyncModule` also imports `SupportPointsModule`.

- [ ] **Step 4: Run** `pnpm turbo run typecheck lint test build` → green.
- [ ] **Step 5: Commit** `feat(api): list device syncs and the items of each sync for admins`

### Task A6: Track A PR

- [ ] `docker build --target api .` succeeds (strict pnpm runtime deps check).
- [ ] Push, open "feat(api): time entries, devices and employees management" with a decisions section; merge it
      before B and C.

---

## Track B — Admin (`feat/admin-time-entries`)

Read first: `deploy-kit:spa-app-shell` (PageBar, actions as `<PageBar>` children) and
`deploy-kit:nextjs-server-action-form` (Server Action + `useActionState`). Existing patterns are
`apps/admin/src/app/login/{actions.ts,login-form.tsx}` (form), `(shell)/support-points/[id]/page.tsx` (detail
page with `cache` + `generateMetadata`) and `components/empty-state.tsx`. Admin tests run in vitest on node
(`apps/admin/test/**/*.test.ts`), so logic lives in plain modules under `src/lib/` and is tested there. Pages are
covered by the PageBar audit test.

### Task B1: Building blocks (UI ports, API mutations, time and form helpers)

**Files:**

- Create: `packages/ui/src/components/{dialog,alert-dialog,select,textarea}.tsx` (shadcn new-york sources adapted
  to the `radix-ui` umbrella import like `sheet.tsx`: `import { Dialog as DialogPrimitive } from 'radix-ui'`,
  `AlertDialog as AlertDialogPrimitive`, `Select as SelectPrimitive`; tokens only, no loose colors (the
  `no-loose-colors` test checks it))
- Modify: `apps/admin/src/lib/api.ts`
- Create: `apps/admin/src/lib/time.ts`, `apps/admin/src/lib/form.ts`
- Test: `apps/admin/test/time.test.ts`, `apps/admin/test/form.test.ts`

**Interfaces:**

- Produces: `api.supportPoint(id)`, `api.createSupportPoint(body)`, `api.updateSupportPoint(id, body)`,
  `api.employees(filter)`, `api.employee(id)`, `api.nextEmployeeCode()`, `api.createEmployee(body)`,
  `api.updateEmployee(id, body)`, `api.device(id)`, `api.registerDevice(body)`, `api.newPairingCode(id)`,
  `api.updateDevice(id, body)`, `api.revokeDevice(id)`, `api.deviceSyncBatches(id, before?)`, `api.syncBatch(id)`;
  `formatInZone(iso, timeZone)`, `formatSkew(ms)`, `COMMON_TIME_ZONES`; `FormState`, `fieldErrorsFrom(zodError)`,
  `stateFromApiError(err, fieldByCode)`.

- [ ] **Step 1: Failing tests**

```ts
// apps/admin/test/time.test.ts
import { describe, expect, it } from 'vitest';
import { formatInZone, formatSkew } from '../src/lib/time';

describe('formatInZone', () => {
  it("shows the instant in the point's zone with its abbreviation", () => {
    expect(formatInZone('2026-12-18T11:00:00Z', 'America/Sao_Paulo')).toBe('18 Dec 2026, 08:00 GMT-3');
    expect(formatInZone('2026-12-18T11:00:00Z', 'America/Manaus')).toBe('18 Dec 2026, 07:00 GMT-4');
  });
});

describe('formatSkew', () => {
  it('reads as ahead/behind and hides noise under 5 s', () => {
    expect(formatSkew(1200)).toBe('in sync');
    expect(formatSkew(12 * 60_000)).toBe('12 min behind');
    expect(formatSkew(-90_000)).toBe('1 min 30 s ahead');
  });
});
```

```ts
// apps/admin/test/form.test.ts
import { createEmployeeBody } from '@repo/api-contract';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/lib/api-error';
import { fieldErrorsFrom, stateFromApiError } from '../src/lib/form';

describe('form helpers', () => {
  it('maps zod issues to the first message per field', () => {
    const r = createEmployeeBody.safeParse({ name: '', code: 10000, registration: 'x', supportPointId: 'nope' });
    expect(r.success).toBe(false);
    const errors = fieldErrorsFrom(r.error!);
    expect(Object.keys(errors).sort()).toEqual(['code', 'name', 'supportPointId']);
  });

  it('puts a known API code under its field and anything else in the form error', () => {
    const map = { EMPLOYEE_CODE_TAKEN: 'code' } as const;
    expect(stateFromApiError(new ApiError(409, 'EMPLOYEE_CODE_TAKEN', 'Taken.'), map)).toEqual({
      ok: false,
      error: null,
      fields: { code: 'Taken.' },
    });
    expect(stateFromApiError(new ApiError(503, 'API_UNREACHABLE', 'Down.'), map)).toEqual({
      ok: false,
      error: 'Down.',
      fields: {},
    });
  });
});
```

`ApiError` moves from `lib/api.ts` to `lib/api-error.ts` (no `server-only`), so tests and client components can
import it. `lib/api.ts` re-exports it.

- [ ] **Step 2: Run** `pnpm --filter admin test` → FAIL (modules missing).

- [ ] **Step 3: Implement helpers**

```ts
// apps/admin/src/lib/time.ts
/** Zones offered first in the support point form; any IANA name can still be typed. */
export const COMMON_TIME_ZONES = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Cuiaba',
  'America/Belem',
  'America/Fortaleza',
  'America/Recife',
  'America/Porto_Velho',
  'America/Rio_Branco',
  'America/Noronha',
] as const;

const cache = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string) {
  let f = cache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone,
      timeZoneName: 'short',
    });
    cache.set(timeZone, f);
  }
  return f;
}

/** `18 Dec 2026, 08:00 GMT-3`: an instant in the support point's zone (spec §8). */
export function formatInZone(iso: string, timeZone: string): string {
  return formatter(timeZone).format(new Date(iso)).replace(/ at /, ', ');
}

/** Clock offset between phone and server; under 5 s is network noise. Positive = phone behind. */
export function formatSkew(ms: number): string {
  const abs = Math.abs(ms);
  if (abs < 5000) return 'in sync';
  const min = Math.floor(abs / 60_000);
  const s = Math.round((abs % 60_000) / 1000);
  const text = min ? (s ? `${min} min ${s} s` : `${min} min`) : `${s} s`;
  return `${text} ${ms > 0 ? 'behind' : 'ahead'}`;
}
```

Check the `en-GB` output on Node 22 once (`node -e`). If it prints `18 Dec 2026, 08:00 GMT-3` directly, drop the
`.replace`.

```ts
// apps/admin/src/lib/form.ts
import type { ZodError } from 'zod';
import { ApiError } from './api-error';

export interface FormState {
  ok: boolean;
  /** Message for the whole form (API down, unexpected error). */
  error: string | null;
  /** First message per field name. */
  fields: Record<string, string>;
}

export const initialFormState: FormState = { ok: false, error: null, fields: {} };

export function fieldErrorsFrom(error: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? '_');
    out[key] ??= issue.message;
  }
  return out;
}

/** API error → form state; codes in `fieldByCode` land under that field (e.g. EMPLOYEE_CODE_TAKEN → code). */
export function stateFromApiError(err: unknown, fieldByCode: Record<string, string>): FormState {
  if (err instanceof ApiError) {
    const field = fieldByCode[err.code];
    return field
      ? { ok: false, error: null, fields: { [field]: err.message } }
      : { ok: false, error: err.message, fields: {} };
  }
  return { ok: false, error: 'Something went wrong. Try again.', fields: {} };
}
```

- [ ] **Step 4: API client mutations** in `lib/api.ts`: an `authedSend(path, schema, method, body?)` like `authed`
      (redirects to `/logout` on 401) and one entry per route listed under _Produces_, each decoding with its contract
      schema. Example:

```ts
async function authedSend<S extends z.ZodTypeAny>(path: string, schema: S, method: string, body?: unknown) {
  const token = await requireSessionToken();
  try {
    return await request(path, schema, { method, body, token });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) redirect('/logout');
    throw err;
  }
}

  createEmployee: (body: CreateEmployeeBody) => authedSend('/employees', employee, 'POST', body),
  updateEmployee: (id: string, body: UpdateEmployeeBody) =>
    authedSend(`/employees/${encodeURIComponent(id)}`, employee, 'PATCH', body),
  employees: (f: { supportPointId?: string; active?: 'true' | 'false'; q?: string } = {}) => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
    return authed(`/employees${qs ? `?${qs}` : ''}`, employeeListResponse);
  },
  deviceSyncBatches: (id: string, before?: string) =>
    authed(`/devices/${encodeURIComponent(id)}/sync-batches${before ? `?before=${encodeURIComponent(before)}` : ''}`,
      syncBatchListResponse),
```

Callers of the old `api.employees(supportPointId)` (the support point detail page) switch to
`api.employees({ supportPointId: id })`.

- [ ] **Step 5: Run** `pnpm --filter admin test && pnpm --filter @repo/ui test && pnpm turbo run typecheck --filter=admin` → PASS.
- [ ] **Step 6: Commit** `feat(admin): add form, time and api helpers for stage 2 screens` (and a separate
      earlier commit `feat: port dialog, alert dialog, select and textarea to @repo/ui` for the `packages/ui` files).

### Task B2: Support point pages

**Files:**

- Modify: `apps/admin/src/app/(shell)/support-points/page.tsx` (action "New support point"),
  `(shell)/support-points/[id]/page.tsx` (Edit action, devices section, `api.supportPoint(id)` instead of the list find),
  `components/support-points-table.tsx` (time zone column)
- Create: `(shell)/support-points/new/page.tsx`, `(shell)/support-points/[id]/edit/page.tsx`,
  `(shell)/support-points/actions.ts`, `components/support-point-form.tsx`

**Interfaces:**

- Consumes: B1 helpers and api entries.
- Produces: `saveSupportPointAction(id: string | null, prev: FormState, form: FormData): Promise<FormState>`.

- [ ] **Step 1: Server Action**

```ts
// apps/admin/src/app/(shell)/support-points/actions.ts
'use server';

import { createSupportPointBody, updateSupportPointBody } from '@repo/api-contract';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { fieldErrorsFrom, stateFromApiError, type FormState } from '@/lib/form';

export async function saveSupportPointAction(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const raw = {
    name: String(form.get('name') ?? ''),
    address: String(form.get('address') ?? '').trim() || null,
    timeZone: String(form.get('timeZone') ?? ''),
    ...(id ? { active: form.get('active') === 'on' } : {}),
  };
  const parsed = (id ? updateSupportPointBody : createSupportPointBody).safeParse(raw);
  if (!parsed.success) return { ok: false, error: null, fields: fieldErrorsFrom(parsed.error) };
  let savedId: string;
  try {
    const sp = id ? await api.updateSupportPoint(id, parsed.data) : await api.createSupportPoint(parsed.data);
    savedId = sp.id;
  } catch (err) {
    return stateFromApiError(err, { SUPPORT_POINT_NAME_TAKEN: 'name' });
  }
  revalidatePath('/support-points');
  redirect(`/support-points/${savedId}`);
}
```

- [ ] **Step 2: Form component** (`'use client'`; `useActionState(saveSupportPointAction.bind(null, id), initialFormState)`;
      fields `name` (Input), `address` (Textarea), `timeZone` (Select with `COMMON_TIME_ZONES` plus an "Other…" Input
      shown when the current value is not in the list), `active` checkbox only when editing; field errors under each
      input with `role="alert"`; submit button "Save" disabled while pending; same markup classes as `login-form.tsx`).

- [ ] **Step 3: Pages**

```tsx
// apps/admin/src/app/(shell)/support-points/new/page.tsx
import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { Section } from '@/components/section';
import { SupportPointForm } from '@/components/support-point-form';

const header = {
  title: 'New support point',
  description: 'A place where employees clock in.',
  parents: [{ label: 'Support points', href: '/support-points' }],
} satisfies PageHeader;

export const metadata = pageMetadata(header);

export default function NewSupportPointPage() {
  return (
    <>
      <PageBar {...header} />
      <Section title="Details">
        <SupportPointForm supportPoint={null} />
      </Section>
    </>
  );
}
```

The edit page uses the detail page's `cache` + `generateMetadata` pattern (title "Edit <name>", parents Support points →
<name>) and renders `<SupportPointForm supportPoint={sp} />`. The list page passes
`<Button asChild><Link href="/support-points/new">New support point</Link></Button>` as `PageBar` children. The detail
page adds an "Edit" button the same way and a "Devices" section (`api.devices()` filtered by `supportPointId`,
columns name, status, last sync).

- [ ] **Step 4: Verify** `pnpm --filter admin test` (PageBar audit passes on the new pages) and
      `pnpm --filter admin build`. Then manually, with `docker compose -f docker-compose.dev.yml up -d db`,
      `pnpm --filter api dev` and `pnpm --filter admin dev`: create, edit, a duplicate name shows under the field.
- [ ] **Step 5: Commit** `feat(admin): create and edit support points`

### Task B3: Employee pages

**Files:**

- Create: `(shell)/employees/page.tsx`, `(shell)/employees/new/page.tsx`, `(shell)/employees/[id]/edit/page.tsx`,
  `(shell)/employees/actions.ts`, `components/employee-form.tsx`, `components/employees-table.tsx`,
  `components/employee-filters.tsx`
- Modify: `(shell)/nav.ts` (add `{ href: '/employees', label: 'Employees', icon: Users }`),
  `(shell)/support-points/[id]/page.tsx` (use `EmployeesTable`, which adds a Code column)

**Interfaces:**

- Produces: `saveEmployeeAction(id: string | null, prev, form)`.

- [ ] **Step 1: Server Action** (same shape as B2):

```ts
export async function saveEmployeeAction(id: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const codeText = String(form.get('code') ?? '').trim();
  const raw = {
    name: String(form.get('name') ?? ''),
    code: /^\d{1,4}$/.test(codeText) ? Number(codeText) : NaN,
    registration: String(form.get('registration') ?? ''),
    role: String(form.get('role') ?? '').trim() || null,
    supportPointId: String(form.get('supportPointId') ?? ''),
    ...(id ? { active: form.get('active') === 'on' } : {}),
  };
  const parsed = (id ? updateEmployeeBody : createEmployeeBody).safeParse(raw);
  if (!parsed.success) return { ok: false, error: null, fields: fieldErrorsFrom(parsed.error) };
  try {
    if (id) await api.updateEmployee(id, parsed.data);
    else await api.createEmployee(parsed.data as CreateEmployeeBody);
  } catch (err) {
    return stateFromApiError(err, { EMPLOYEE_CODE_TAKEN: 'code', BAD_REQUEST: 'registration' });
  }
  revalidatePath('/employees');
  redirect('/employees');
}
```

- [ ] **Step 2: List page.** `searchParams` (`point`, `status` = `active|inactive|all`, default `active`; `q`) →
      `api.employees({ supportPointId, active, q })`. `EmployeeFilters` is a plain `<form method="get">` (Select for
      point and status, Input for search, "Filter" button), so it needs no client JS. The table has columns Code (mono),
      Name, Registration, Role, Home point (name from `api.supportPoints()`), Status, and an "Edit" link. Empty state:
      "No employees match these filters". PageBar action: "New employee".
- [ ] **Step 3: New page.** It loads `api.nextEmployeeCode()` and `api.supportPoints()` (active only) and renders
      `<EmployeeForm employee={null} suggestedCode={code} supportPoints={…} />`. The code input is `inputMode="numeric"`,
      `pattern="\d{1,4}"`, `defaultValue={suggestedCode ?? ''}`, with the hint "Lowest free code: N". When
      `suggestedCode` is null: "All 10 000 codes are in use".
- [ ] **Step 4: Edit page.** `api.employee(id)` (404 → `notFound()`), with an `active` checkbox.
- [ ] **Step 5: Verify** as in B2; also check that a taken code shows "Another active employee already has this code."
      under Code.
- [ ] **Step 6: Commit** `feat(admin): list, create and edit employees with punch codes`

### Task B4: Device pages

**Files:**

- Create: `(shell)/devices/page.tsx`, `(shell)/devices/new/page.tsx`, `(shell)/devices/[id]/page.tsx`,
  `(shell)/devices/actions.ts`, `components/device-status-badge.tsx`, `components/pairing-code-panel.tsx`,
  `components/register-device-form.tsx`, `components/device-actions.tsx`, `components/devices-table.tsx`
- Modify: `(shell)/nav.ts` (add `{ href: '/devices', label: 'Devices', icon: Smartphone }`)

**Interfaces:**

- Produces: `registerDeviceAction(prev: PairingState, form): Promise<PairingState>`,
  `newPairingCodeAction(id: string, prev: PairingState): Promise<PairingState>`, `revokeDeviceAction(id: string)`,
  `updateDeviceAction(id, prev, form)`, where
  `interface PairingState extends FormState { pairing: { code: string; expiresAt: string; deviceId: string } | null }`.

- [ ] **Step 1: Actions**

```ts
export interface PairingState extends FormState {
  pairing: { code: string; expiresAt: string; deviceId: string } | null;
}
export const initialPairingState: PairingState = { ...initialFormState, pairing: null };

export async function registerDeviceAction(_prev: PairingState, form: FormData): Promise<PairingState> {
  const parsed = createDeviceRegistrationBody.safeParse({
    name: String(form.get('name') ?? ''),
    supportPointId: String(form.get('supportPointId') ?? ''),
  });
  if (!parsed.success) return { ...initialPairingState, fields: fieldErrorsFrom(parsed.error) };
  try {
    const res = await api.registerDevice(parsed.data);
    revalidatePath('/devices');
    return {
      ...initialPairingState,
      ok: true,
      pairing: { code: res.pairingCode, expiresAt: res.pairingExpiresAt, deviceId: res.device.id },
    };
  } catch (err) {
    return { ...stateFromApiError(err, {}), pairing: null };
  }
}

export async function newPairingCodeAction(id: string, _prev: PairingState): Promise<PairingState> {
  try {
    const res = await api.newPairingCode(id);
    revalidatePath(`/devices/${id}`);
    return {
      ...initialPairingState,
      ok: true,
      pairing: { code: res.pairingCode, expiresAt: res.pairingExpiresAt, deviceId: id },
    };
  } catch (err) {
    return { ...stateFromApiError(err, {}), pairing: null };
  }
}

export async function revokeDeviceAction(id: string): Promise<void> {
  await api.revokeDevice(id);
  revalidatePath('/devices');
  revalidatePath(`/devices/${id}`);
}
```

The pairing code exists only in the action's returned state, which lives in the client's React state. It is never
put in a URL, cookie or log.

- [ ] **Step 2: Components.** `DeviceStatusBadge` maps pending → `muted` "Waiting for pairing", active → `success`
      "Active", revoked → `danger` "Revoked". `PairingCodePanel` (`'use client'`) shows the code in `font-mono text-4xl
tracking-widest`, "Type this code in the app on the phone", and a countdown from `expiresAt` (a `useSyncExternalStore`
      ticking each second, as `useIsMobile` does, so no `setState` in effects). At zero it shows "Expired. Generate a new
      code." `RegisterDeviceForm` shows the form, or the panel once `state.pairing` is set, with a link "Go to device".
      `DeviceActions` (`'use client'`) holds Edit (a Dialog with name + point Select → `updateDeviceAction`), New pairing
      code (a form → `newPairingCodeAction`, then the panel in a Dialog) and Revoke (an AlertDialog: "Revoke <name>? The
      phone stops recording uploads immediately. Entries still on it upload after it is paired again." → `revokeDeviceAction`).
      Revoke is hidden when the status is `revoked`.
- [ ] **Step 3: Pages.** `/devices` is a table (name → link, point, status, last seen, last sync, "Waiting on phone" =
      `lastQueueSize ?? '—'`, app version) with the action "Register device". `/devices/new` holds `RegisterDeviceForm`
      with the active points. `/devices/[id]` (title = device name, parents Devices) shows a facts list (status, point,
      paired at, last seen, last sync, app version, all times through `formatInZone` with the point's zone), the
      `DeviceActions` as PageBar children, and a "Syncs" section (Task B5).
- [ ] **Step 4: Verify** manually: register → code shown; pair with `curl -X POST localhost:4050/device/pair -H
'content-type: application/json' -d '{"code":"…"}'`; the status turns Active after a refresh; revoke → Revoked.
- [ ] **Step 5: Commit** `feat(admin): register, pair, edit and revoke devices`

### Task B5: Syncs of a device and items of a sync

**Files:**

- Create: `components/sync-batches-table.tsx`, `components/sync-items-table.tsx`, `components/entry-flags.tsx`,
  `(shell)/devices/[id]/syncs/[batchId]/page.tsx`
- Modify: `(shell)/devices/[id]/page.tsx` (Syncs section with `?before=` pagination)
- Test: `apps/admin/test/flags.test.ts`

**Interfaces:**

- Produces: `FLAG_LABELS: Record<TimeEntryFlag, { label: string; hint: string }>` in `src/lib/flags.ts`.

- [ ] **Step 1: Failing test**

```ts
// apps/admin/test/flags.test.ts
import { TIME_ENTRY_FLAGS } from '@repo/api-contract';
import { describe, expect, it } from 'vitest';
import { FLAG_LABELS } from '../src/lib/flags';

describe('FLAG_LABELS', () => {
  it('has a label and hint for every flag the API can send', () => {
    for (const f of TIME_ENTRY_FLAGS) {
      expect(FLAG_LABELS[f].label).toBeTruthy();
      expect(FLAG_LABELS[f].hint).toBeTruthy();
    }
  });
});
```

- [ ] **Step 2: Implement `src/lib/flags.ts`**

```ts
import type { TimeEntryFlag } from '@repo/api-contract';

export const FLAG_LABELS: Record<TimeEntryFlag, { label: string; hint: string }> = {
  clock_skew: {
    label: 'Clock off',
    hint: "The phone's clock was more than 5 minutes off the server's when it uploaded.",
  },
  future: { label: 'Future time', hint: 'Recorded more than 5 minutes after the server received it.' },
  clock_rewind: { label: 'Clock went back', hint: 'Recorded earlier than the punch before it on this phone.' },
  before_registration: { label: 'Before pairing', hint: 'Recorded before this phone was paired.' },
  code_changed: { label: 'Code changed', hint: "The employee's code changed after this punch was made offline." },
};
```

- [ ] **Step 3: Tables and page.** `SyncBatchesTable` has columns received at (link to the batch page), phone sent at,
      clock (`formatSkew`), entries, accepted / duplicate / rejected (rejected in `text-danger` when > 0), waiting on
      phone, app version. Below it, an "Older" link `?before=<nextBefore>` when `nextBefore` is set. The batch page
      (title "Sync <received at>", parents Devices → <device name>) shows the batch facts and `SyncItemsTable` with
      columns #, code, employee (`employeeName ?? 'Unknown employee'`), point, recorded at (point zone), status badge
      (accepted `success`, duplicate `muted` "Already received", rejected `danger`), reason, and flags (`EntryFlags` =
      `Badge variant="warning"` + `Tooltip` with the hint). When `item.recordedDeviceId !== batch.deviceId` it adds a
      muted line "recorded under a previous registration".
- [ ] **Step 4: Verify** `pnpm --filter admin test && pnpm --filter admin build`. Manually: send a batch with `curl`
      (body from the API test) and check both pages.
- [ ] **Step 5: Commit** `feat(admin): show device syncs and the entries of each sync`

### Task B6: Overview counters and PR

- [ ] Overview page (`(shell)/page.tsx`) adds four `Stat`s, all from two existing calls (`api.employees({ active:
'true' })`, `api.devices()`): active employees, active devices (`status === 'active'`), devices with a backlog
      (`(lastQueueSize ?? 0) > 0`), and the last sync (the latest `lastSyncAt`, shown relative, or "Never"). Commit
      `feat(admin): add employee and device counters to the overview`.
- [ ] `docker build --target admin .` succeeds; `pnpm turbo run typecheck lint test build` green; push; PR
      "feat(admin): support points, employees, devices and syncs"; merge after Track A.

---

## Track C — Mobile (`feat/mobile-time-entries`)

Read first: `deploy-kit:react-native-mobile-app` (`references/architecture.md`, MVVM and the offline queue; the queue
there uses MMKV, while here it uses SQLite by Pedro's decision, with the same rules: id from the app, a network
error stops the pass, a rejection never blocks the rest, single-flight flush) and `apps/mobile/jest.config.js` (the
`logic` project is plain Node; importing `react-native`/`expo-router` there throws).

Verified while planning: `require('node:sqlite')` works inside the `logic` Jest project on Node 22.23, so repository
tests run real SQLite without a native module. Track 0 (Task 0.4) already raised the root `engines.node` to `>=22.13`.

### Task C1: Native modules, database port, migrations

**Files:**

- Modify: `apps/mobile/package.json` (via `pnpm --filter mobile exec expo install expo-sqlite expo-crypto`),
  `apps/mobile/app.json` (add `"expo-sqlite"` to `plugins` if `expo install` doesn't), `pnpm-lock.yaml`
- Create: `apps/mobile/src/services/database/sql-database.ts`, `expo-sqlite-database.ts`, `migrations.ts`, `migrate.ts`,
  `index.ts`
- Create: `apps/mobile/test/node-sqlite-database.ts`, `apps/mobile/test/fakes/expo-crypto.js`
- Modify: `apps/mobile/test/logic-setup.js` (mock `expo-crypto` and `expo-sqlite`)
- Test: `apps/mobile/src/services/database/migrate.test.ts`

**Interfaces:**

- Produces:

```ts
export type SqlValue = string | number | null;
export interface RunResult {
  changes: number;
  lastInsertRowId: number;
}
export interface SqlDatabase {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<RunResult>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  /** Exclusive transaction: only `tx` runs inside it; other callers wait. Rolls back if `fn` throws. */
  transaction<T>(fn: (tx: SqlDatabase) => Promise<T>): Promise<T>;
}
export const MIGRATIONS: readonly string[];
export function migrate(db: SqlDatabase): Promise<number>; // returns the resulting user_version
export function openNodeDatabase(): SqlDatabase; // test only, ':memory:'
export function getDatabase(): Promise<SqlDatabase>; // app singleton (services/database/index.ts)
```

- [ ] **Step 1: Add the native modules**

Run: `pnpm --filter mobile exec expo install expo-sqlite expo-crypto`
Expected: both added to `apps/mobile/package.json` with SDK 57 versions.

- [ ] **Step 2: Failing test**

```ts
// apps/mobile/src/services/database/migrate.test.ts
import { openNodeDatabase } from '../../../test/node-sqlite-database';
import { migrate } from './migrate';
import { MIGRATIONS } from './migrations';

describe('migrate', () => {
  it('creates the schema on a fresh database and sets user_version', async () => {
    const db = openNodeDatabase();
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    const tables = await db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`);
    expect(tables.map((t) => t.name)).toEqual(expect.arrayContaining(['sync_batches', 'time_entries']));
    const indexes = await db.all<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'time_entries_%'`,
    );
    expect(indexes.map((i) => i.name).sort()).toEqual([
      'time_entries_batch_idx',
      'time_entries_employee_recorded_idx',
      'time_entries_recorded_idx',
      'time_entries_status_seq_idx',
    ]);
  });

  it('is idempotent', async () => {
    const db = openNodeDatabase();
    await migrate(db);
    expect(await migrate(db)).toBe(MIGRATIONS.length);
  });

  it('rolls back a failing migration and keeps the previous version', async () => {
    const db = openNodeDatabase();
    await expect(
      migrate(db, [...MIGRATIONS, 'CREATE TABLE broken (']).catch((e) => {
        throw e;
      }),
    ).rejects.toThrow();
    expect((await db.first<{ user_version: number }>('PRAGMA user_version'))!.user_version).toBe(MIGRATIONS.length);
  });

  it('enforces the status check', async () => {
    const db = openNodeDatabase();
    await migrate(db);
    await expect(
      db.run(`INSERT INTO time_entries (id, employee_id, employee_code, employee_name, support_point_id, device_id,
        recorded_at, recorded_at_ms, tz_offset_minutes, status) VALUES ('a','e',1,'n','p','d','x',0,0,'lost')`),
    ).rejects.toThrow(/CHECK/);
  });
});
```

`migrate(db, list = MIGRATIONS)`: the second parameter exists for this test.

- [ ] **Step 3: Run** `pnpm --filter mobile test -- migrate` → FAIL (modules missing).

- [ ] **Step 4: Implement**

```ts
// apps/mobile/src/services/database/sql-database.ts
// Port over SQLite. The app uses expo-sqlite (expo-sqlite-database.ts); the `logic` tests use Node's built-in
// node:sqlite (test/node-sqlite-database.ts), so repositories run real SQL in plain Node.
export type SqlValue = string | number | null;
export interface RunResult {
  changes: number;
  lastInsertRowId: number;
}
export interface SqlDatabase {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<RunResult>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  /** Exclusive transaction: only `tx` runs inside it; other callers wait. Rolls back if `fn` throws. */
  transaction<T>(fn: (tx: SqlDatabase) => Promise<T>): Promise<T>;
}
```

```ts
// apps/mobile/src/services/database/migrations.ts
// Device schema, in order. NEVER edit a migration that shipped in a build or OTA: append a new one.
// Spec 2026-12-18-stage-2-time-entries §7.4 explains every column.
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE sync_batches (
    id                 TEXT PRIMARY KEY,
    status             TEXT NOT NULL DEFAULT 'sending' CHECK (status IN ('sending', 'done', 'failed')),
    entry_count        INTEGER NOT NULL,
    created_at_ms      INTEGER NOT NULL,
    attempts           INTEGER NOT NULL DEFAULT 0,
    last_attempt_at_ms INTEGER,
    next_attempt_at_ms INTEGER,
    last_error         TEXT,
    acked_at_ms        INTEGER,
    server_received_at TEXT,
    clock_skew_ms      INTEGER,
    accepted_count     INTEGER,
    duplicate_count    INTEGER,
    rejected_count     INTEGER
  );
  CREATE INDEX sync_batches_status_idx ON sync_batches (status, created_at_ms);
  CREATE INDEX sync_batches_created_idx ON sync_batches (created_at_ms DESC);

  CREATE TABLE time_entries (
    seq               INTEGER PRIMARY KEY AUTOINCREMENT,
    id                TEXT NOT NULL UNIQUE,
    employee_id       TEXT NOT NULL,
    employee_code     INTEGER NOT NULL,
    employee_name     TEXT NOT NULL,
    support_point_id  TEXT NOT NULL,
    device_id         TEXT NOT NULL,
    recorded_at       TEXT NOT NULL,
    recorded_at_ms    INTEGER NOT NULL,
    tz_offset_minutes INTEGER NOT NULL,
    status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_batch', 'synced', 'rejected')),
    batch_id          TEXT REFERENCES sync_batches (id),
    result            TEXT CHECK (result IN ('accepted', 'duplicate', 'rejected')),
    reject_reason     TEXT,
    synced_at_ms      INTEGER
  );
  CREATE INDEX time_entries_status_seq_idx ON time_entries (status, seq);
  CREATE INDEX time_entries_batch_idx ON time_entries (batch_id);
  CREATE INDEX time_entries_recorded_idx ON time_entries (recorded_at_ms);
  CREATE INDEX time_entries_employee_recorded_idx ON time_entries (employee_id, recorded_at_ms);
  `,
];
```

```ts
// apps/mobile/src/services/database/migrate.ts
import type { SqlDatabase } from './sql-database';
import { MIGRATIONS } from './migrations';

/** Applies the migrations above PRAGMA user_version, each in its own transaction. Returns the new version. */
export async function migrate(db: SqlDatabase, list: readonly string[] = MIGRATIONS): Promise<number> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < list.length) {
    const next = version + 1;
    await db.transaction(async (tx) => {
      await tx.exec(list[version]!);
      await tx.exec(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
  return version;
}
```

```ts
// apps/mobile/src/services/database/expo-sqlite-database.ts
import * as SQLite from 'expo-sqlite';
import type { RunResult, SqlDatabase, SqlValue } from './sql-database';

function wrap(db: SQLite.SQLiteDatabase | SQLite.Transaction): Omit<SqlDatabase, 'transaction'> {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SqlValue[] = []): Promise<RunResult> => {
      const r = await db.runAsync(sql, params);
      return { changes: r.changes, lastInsertRowId: r.lastInsertRowId };
    },
    all: (sql, params: SqlValue[] = []) => db.getAllAsync(sql, params),
    first: async (sql, params: SqlValue[] = []) => (await db.getFirstAsync(sql, params)) ?? null,
  };
}

export async function openExpoDatabase(name = 'ott.db'): Promise<SqlDatabase> {
  const db = await SQLite.openDatabaseAsync(name);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const self: SqlDatabase = {
    ...wrap(db),
    async transaction(fn) {
      let out!: Awaited<ReturnType<typeof fn>>;
      await db.withExclusiveTransactionAsync(async (txn) => {
        const tx: SqlDatabase = { ...wrap(txn), transaction: (inner) => inner(tx) };
        out = await fn(tx);
      });
      return out;
    },
  };
  return self;
}
```

Check the exact `expo-sqlite` SDK 57 names (`withExclusiveTransactionAsync`, `Transaction`) in its `.d.ts`. If
`Transaction` is not exported as a type, use `Parameters<Parameters<SQLite.SQLiteDatabase['withExclusiveTransactionAsync']>[0]>[0]`.

```ts
// apps/mobile/src/services/database/index.ts
// App singleton: opened and migrated once. Never cleared by a device reset (spec §7.1).
import { migrate } from './migrate';
import { openExpoDatabase } from './expo-sqlite-database';
import type { SqlDatabase } from './sql-database';

let opening: Promise<SqlDatabase> | null = null;
export function getDatabase(): Promise<SqlDatabase> {
  opening ??= openExpoDatabase().then(async (db) => {
    await migrate(db);
    return db;
  });
  return opening;
}
export type { SqlDatabase, SqlValue } from './sql-database';
```

```ts
// apps/mobile/test/node-sqlite-database.ts
// SqlDatabase over Node's built-in node:sqlite (synchronous), for `logic` tests: real SQLite, no native module.
import { DatabaseSync } from 'node:sqlite';
import type { RunResult, SqlDatabase, SqlValue } from '../src/services/database/sql-database';

export function openNodeDatabase(): SqlDatabase {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  let chain: Promise<unknown> = Promise.resolve();
  const base = {
    exec: async (sql: string) => void db.exec(sql),
    run: async (sql: string, params: SqlValue[] = []): Promise<RunResult> => {
      const r = db.prepare(sql).run(...params);
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    all: async <T>(sql: string, params: SqlValue[] = []) => db.prepare(sql).all(...params) as T[],
    first: async <T>(sql: string, params: SqlValue[] = []) => (db.prepare(sql).get(...params) as T | undefined) ?? null,
  };
  const self: SqlDatabase = {
    ...base,
    // Exclusive like expo's: transactions queue behind each other.
    transaction<T>(fn: (tx: SqlDatabase) => Promise<T>): Promise<T> {
      const run = chain.then(async () => {
        db.exec('BEGIN IMMEDIATE');
        const tx: SqlDatabase = { ...base, transaction: (inner) => inner(tx) };
        try {
          const out = await fn(tx);
          db.exec('COMMIT');
          return out;
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      });
      chain = run.catch(() => undefined);
      return run;
    },
  };
  return self;
}
```

`logic-setup.js` additions:

```js
jest.mock('expo-crypto', () => ({ randomUUID: () => require('node:crypto').randomUUID() }));
jest.mock('expo-sqlite', () => {
  throw new Error('expo-sqlite is native: use the SqlDatabase port (test/node-sqlite-database.ts) in logic tests');
});
```

For the `ui` project, add the same `expo-crypto` mock and mock `@/services/database` to return
`openNodeDatabase()` (migrated) in `test/ui-setup.js`.

- [ ] **Step 5: Run** `pnpm --filter mobile test && pnpm --filter mobile typecheck && pnpm --filter mobile lint` → PASS.
- [ ] **Step 6: Commit** `feat(mobile): add the SQLite database port and device migrations`
      (`apps/mobile/package.json`, the lockfile and `app.json` go in this commit. The OTA gate will skip this merge,
      which is intended: spec §7.9.)

### Task C2: Time entries repository

**Files:**

- Create: `apps/mobile/src/features/time-entries/model/types.ts`, `time-entries-repository.ts`
- Test: `apps/mobile/src/features/time-entries/model/time-entries-repository.test.ts`

**Interfaces:**

- Consumes: `SqlDatabase`, `migrate`, `openNodeDatabase` (C1); `SyncBatchResponse` (contract).
- Produces:

```ts
export type EntryStatus = 'pending' | 'in_batch' | 'synced' | 'rejected';
export type BatchStatus = 'sending' | 'done' | 'failed';
export interface NewEntry {
  id: string;
  employeeId: string;
  employeeCode: number;
  employeeName: string;
  supportPointId: string;
  deviceId: string;
  recordedAt: string;
  recordedAtMs: number;
  tzOffsetMinutes: number;
}
export interface LocalEntry extends NewEntry {
  seq: number;
  status: EntryStatus;
  batchId: string | null;
  result: 'accepted' | 'duplicate' | 'rejected' | null;
  rejectReason: string | null;
  syncedAtMs: number | null;
}
export interface LocalBatch {
  id: string;
  status: BatchStatus;
  entryCount: number;
  createdAtMs: number;
  attempts: number;
  lastAttemptAtMs: number | null;
  nextAttemptAtMs: number | null;
  lastError: string | null;
  ackedAtMs: number | null;
  serverReceivedAt: string | null;
  clockSkewMs: number | null;
  acceptedCount: number | null;
  duplicateCount: number | null;
  rejectedCount: number | null;
}
export interface QueueCounts {
  pending: number;
  inBatch: number;
  rejected: number;
}

export function createTimeEntriesRepository(db: SqlDatabase): {
  insert(e: NewEntry): Promise<LocalEntry>;
  /** Deletes the entry only while it is pending (undo window). True when deleted. */
  undo(id: string): Promise<boolean>;
  lastForEmployee(employeeId: string, sinceMs: number): Promise<LocalEntry | null>;
  counts(): Promise<QueueCounts>;
  /** pending + in_batch + rejected, newest first. */
  listUnsynced(limit?: number): Promise<LocalEntry[]>;
  openBatch(): Promise<LocalBatch | null>;
  /** One transaction: a new batch with up to `max` pending entries recorded at or before `olderThanMs`. Null if none. */
  buildBatch(batchId: string, nowMs: number, olderThanMs: number, max: number): Promise<LocalBatch | null>;
  entriesOf(batchId: string): Promise<LocalEntry[]>;
  recordAttempt(batchId: string, nowMs: number, error: string, nextAttemptAtMs: number): Promise<void>;
  applyResult(batchId: string, res: SyncBatchResponse, nowMs: number): Promise<void>;
  failBatch(batchId: string, error: string, nowMs: number): Promise<void>;
  retryRejected(ids: string[]): Promise<number>;
  discardRejected(ids: string[]): Promise<number>;
  listBatches(limit?: number): Promise<LocalBatch[]>;
  getBatch(id: string): Promise<{ batch: LocalBatch; entries: LocalEntry[] } | null>;
  /** Deletes synced entries and done batches older than `beforeMs`; keeps pending/rejected forever. */
  prune(beforeMs: number): Promise<void>;
};
export type TimeEntriesRepository = ReturnType<typeof createTimeEntriesRepository>;
```

- [ ] **Step 1: Failing tests**

```ts
// apps/mobile/src/features/time-entries/model/time-entries-repository.test.ts
import { randomUUID } from 'node:crypto';
import { migrate } from '@/services/database/migrate';
import { openNodeDatabase } from '../../../../test/node-sqlite-database';
import { createTimeEntriesRepository, type NewEntry } from './time-entries-repository';

async function setup() {
  const db = openNodeDatabase();
  await migrate(db);
  return createTimeEntriesRepository(db);
}
const entry = (over: Partial<NewEntry> = {}): NewEntry => ({
  id: randomUUID(),
  employeeId: 'emp-1',
  employeeCode: 42,
  employeeName: 'Ana',
  supportPointId: 'sp-1',
  deviceId: 'dev-1',
  recordedAt: '2026-12-18T08:00:00.000-03:00',
  recordedAtMs: 1_000,
  tzOffsetMinutes: -180,
  ...over,
});

describe('time entries repository', () => {
  it('inserts with an increasing seq and counts pending', async () => {
    const repo = await setup();
    const a = await repo.insert(entry());
    const b = await repo.insert(entry());
    expect(b.seq).toBeGreaterThan(a.seq);
    expect(await repo.counts()).toEqual({ pending: 2, inBatch: 0, rejected: 0 });
  });

  it('undo deletes only pending entries', async () => {
    const repo = await setup();
    const a = await repo.insert(entry({ recordedAtMs: 0 }));
    expect(await repo.undo(a.id)).toBe(true);
    const b = await repo.insert(entry({ recordedAtMs: 0 }));
    await repo.buildBatch('b1', 100, 100, 200);
    expect(await repo.undo(b.id)).toBe(false);
  });

  it('finds the last entry of an employee within a window', async () => {
    const repo = await setup();
    await repo.insert(entry({ recordedAtMs: 10_000 }));
    expect(await repo.lastForEmployee('emp-1', 5_000)).not.toBeNull();
    expect(await repo.lastForEmployee('emp-1', 20_000)).toBeNull();
  });

  it('builds a batch of the oldest eligible pending entries, capped, in seq order', async () => {
    const repo = await setup();
    for (let i = 0; i < 5; i++) await repo.insert(entry({ recordedAtMs: i * 1000 }));
    await repo.insert(entry({ recordedAtMs: 99_000 })); // inside the undo window
    const batch = await repo.buildBatch('b1', 100_000, 95_000, 3);
    expect(batch).toMatchObject({ id: 'b1', status: 'sending', entryCount: 3 });
    const entries = await repo.entriesOf('b1');
    expect(entries.map((e) => e.recordedAtMs)).toEqual([0, 1000, 2000]);
    expect(await repo.counts()).toEqual({ pending: 3, inBatch: 3, rejected: 0 });
    expect((await repo.openBatch())!.id).toBe('b1');
  });

  it('returns null and creates nothing when no entry is eligible', async () => {
    const repo = await setup();
    await repo.insert(entry({ recordedAtMs: 99_000 }));
    expect(await repo.buildBatch('b1', 100_000, 95_000, 200)).toBeNull();
    expect(await repo.listBatches()).toEqual([]);
  });

  it('applies a server result per entry and closes the batch', async () => {
    const repo = await setup();
    const [a, b, c] = [
      await repo.insert(entry({ recordedAtMs: 0 })),
      await repo.insert(entry({ recordedAtMs: 0 })),
      await repo.insert(entry({ recordedAtMs: 0 })),
    ];
    await repo.buildBatch('b1', 10, 10, 200);
    await repo.applyResult(
      'b1',
      {
        batchId: 'b1',
        receivedAt: '2026-12-18T11:00:00.000Z',
        clockSkewMs: 1500,
        replayed: false,
        results: [
          { id: a!.id, status: 'accepted', reason: null },
          { id: b!.id, status: 'duplicate', reason: null },
          { id: c!.id, status: 'rejected', reason: 'EMPLOYEE_NOT_FOUND' },
        ],
        counts: { accepted: 1, duplicate: 1, rejected: 1 },
      },
      20,
    );
    expect(await repo.counts()).toEqual({ pending: 0, inBatch: 0, rejected: 1 });
    const detail = (await repo.getBatch('b1'))!;
    expect(detail.batch).toMatchObject({
      status: 'done',
      acceptedCount: 1,
      duplicateCount: 1,
      rejectedCount: 1,
      clockSkewMs: 1500,
    });
    expect(detail.entries.find((e) => e.id === c!.id)).toMatchObject({
      status: 'rejected',
      rejectReason: 'EMPLOYEE_NOT_FOUND',
    });
  });

  it('records attempts with the next retry time', async () => {
    const repo = await setup();
    await repo.insert(entry({ recordedAtMs: 0 }));
    await repo.buildBatch('b1', 10, 10, 200);
    await repo.recordAttempt('b1', 20, 'Network request failed', 5020);
    expect(await repo.openBatch()).toMatchObject({
      attempts: 1,
      lastError: 'Network request failed',
      nextAttemptAtMs: 5020,
    });
  });

  it('fails a batch, then retry puts its entries back to pending and discard deletes them', async () => {
    const repo = await setup();
    const a = await repo.insert(entry({ recordedAtMs: 0 }));
    const b = await repo.insert(entry({ recordedAtMs: 0 }));
    await repo.buildBatch('b1', 10, 10, 200);
    await repo.failBatch('b1', 'Bad request', 20);
    expect(await repo.counts()).toEqual({ pending: 0, inBatch: 0, rejected: 2 });
    expect((await repo.listUnsynced())[0]!.rejectReason).toBe('BATCH_REJECTED');
    expect(await repo.retryRejected([a.id])).toBe(1);
    expect(await repo.discardRejected([b.id])).toBe(1);
    expect(await repo.counts()).toEqual({ pending: 1, inBatch: 0, rejected: 0 });
  });

  it('prunes old synced data and keeps pending and rejected', async () => {
    const repo = await setup();
    const kept = await repo.insert(entry({ recordedAtMs: 0 }));
    const gone = await repo.insert(entry({ recordedAtMs: 0 }));
    await repo.buildBatch('b1', 10, 10, 1); // only `kept`... seq order: kept first
    await repo.applyResult(
      'b1',
      {
        batchId: 'b1',
        receivedAt: '2026-12-18T11:00:00.000Z',
        clockSkewMs: 0,
        replayed: false,
        results: [{ id: kept.id, status: 'accepted', reason: null }],
        counts: { accepted: 1, duplicate: 0, rejected: 0 },
      },
      20,
    );
    await repo.prune(1_000);
    expect(await repo.getBatch('b1')).toBeNull();
    expect((await repo.listUnsynced()).map((e) => e.id)).toEqual([gone.id]);
  });
});
```

- [ ] **Step 2: Run** `pnpm --filter mobile test -- time-entries-repository` → FAIL.

- [ ] **Step 3: Implement**

```ts
// apps/mobile/src/features/time-entries/model/time-entries-repository.ts
// Every SQL statement for the local queue (time_entries) and upload history (sync_batches). Plain TS over the
// SqlDatabase port: no expo, no react-native, so it runs in the `logic` tests against node:sqlite.
import type { SyncBatchResponse } from '@repo/api-contract';
import type { SqlDatabase } from '@/services/database/sql-database';
import type { LocalBatch, LocalEntry, NewEntry, QueueCounts } from './types';
export type * from './types';

interface EntryRow {
  seq: number;
  id: string;
  employee_id: string;
  employee_code: number;
  employee_name: string;
  support_point_id: string;
  device_id: string;
  recorded_at: string;
  recorded_at_ms: number;
  tz_offset_minutes: number;
  status: LocalEntry['status'];
  batch_id: string | null;
  result: LocalEntry['result'];
  reject_reason: string | null;
  synced_at_ms: number | null;
}
interface BatchRow {
  id: string;
  status: LocalBatch['status'];
  entry_count: number;
  created_at_ms: number;
  attempts: number;
  last_attempt_at_ms: number | null;
  next_attempt_at_ms: number | null;
  last_error: string | null;
  acked_at_ms: number | null;
  server_received_at: string | null;
  clock_skew_ms: number | null;
  accepted_count: number | null;
  duplicate_count: number | null;
  rejected_count: number | null;
}

const toEntry = (r: EntryRow): LocalEntry => ({
  seq: r.seq,
  id: r.id,
  employeeId: r.employee_id,
  employeeCode: r.employee_code,
  employeeName: r.employee_name,
  supportPointId: r.support_point_id,
  deviceId: r.device_id,
  recordedAt: r.recorded_at,
  recordedAtMs: r.recorded_at_ms,
  tzOffsetMinutes: r.tz_offset_minutes,
  status: r.status,
  batchId: r.batch_id,
  result: r.result,
  rejectReason: r.reject_reason,
  syncedAtMs: r.synced_at_ms,
});
const toBatch = (r: BatchRow): LocalBatch => ({
  id: r.id,
  status: r.status,
  entryCount: r.entry_count,
  createdAtMs: r.created_at_ms,
  attempts: r.attempts,
  lastAttemptAtMs: r.last_attempt_at_ms,
  nextAttemptAtMs: r.next_attempt_at_ms,
  lastError: r.last_error,
  ackedAtMs: r.acked_at_ms,
  serverReceivedAt: r.server_received_at,
  clockSkewMs: r.clock_skew_ms,
  acceptedCount: r.accepted_count,
  duplicateCount: r.duplicate_count,
  rejectedCount: r.rejected_count,
});
const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');

export function createTimeEntriesRepository(db: SqlDatabase) {
  return {
    async insert(e: NewEntry): Promise<LocalEntry> {
      const r = await db.run(
        `INSERT INTO time_entries (id, employee_id, employee_code, employee_name, support_point_id, device_id,
           recorded_at, recorded_at_ms, tz_offset_minutes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          e.id,
          e.employeeId,
          e.employeeCode,
          e.employeeName,
          e.supportPointId,
          e.deviceId,
          e.recordedAt,
          e.recordedAtMs,
          e.tzOffsetMinutes,
        ],
      );
      return toEntry((await db.first<EntryRow>('SELECT * FROM time_entries WHERE seq = ?', [r.lastInsertRowId]))!);
    },

    async undo(id: string) {
      return (await db.run(`DELETE FROM time_entries WHERE id = ? AND status = 'pending'`, [id])).changes === 1;
    },

    async lastForEmployee(employeeId: string, sinceMs: number) {
      const r = await db.first<EntryRow>(
        `SELECT * FROM time_entries WHERE employee_id = ? AND recorded_at_ms >= ? ORDER BY recorded_at_ms DESC LIMIT 1`,
        [employeeId, sinceMs],
      );
      return r ? toEntry(r) : null;
    },

    async counts(): Promise<QueueCounts> {
      const rows = await db.all<{ status: string; n: number }>(
        `SELECT status, count(*) AS n FROM time_entries WHERE status IN ('pending', 'in_batch', 'rejected') GROUP BY status`,
      );
      const n = (s: string) => rows.find((r) => r.status === s)?.n ?? 0;
      return { pending: n('pending'), inBatch: n('in_batch'), rejected: n('rejected') };
    },

    async listUnsynced(limit = 500) {
      const rows = await db.all<EntryRow>(
        `SELECT * FROM time_entries WHERE status IN ('pending', 'in_batch', 'rejected') ORDER BY seq DESC LIMIT ?`,
        [limit],
      );
      return rows.map(toEntry);
    },

    async openBatch() {
      const r = await db.first<BatchRow>(
        `SELECT * FROM sync_batches WHERE status = 'sending' ORDER BY created_at_ms LIMIT 1`,
      );
      return r ? toBatch(r) : null;
    },

    async buildBatch(batchId: string, nowMs: number, olderThanMs: number, max: number) {
      return db.transaction(async (tx) => {
        const ids = await tx.all<{ id: string }>(
          `SELECT id FROM time_entries WHERE status = 'pending' AND recorded_at_ms <= ? ORDER BY seq LIMIT ?`,
          [olderThanMs, max],
        );
        if (!ids.length) return null;
        await tx.run(`INSERT INTO sync_batches (id, entry_count, created_at_ms) VALUES (?, ?, ?)`, [
          batchId,
          ids.length,
          nowMs,
        ]);
        await tx.run(
          `UPDATE time_entries SET status = 'in_batch', batch_id = ? WHERE id IN (${placeholders(ids.length)})`,
          [batchId, ...ids.map((x) => x.id)],
        );
        return toBatch((await tx.first<BatchRow>('SELECT * FROM sync_batches WHERE id = ?', [batchId]))!);
      });
    },

    async entriesOf(batchId: string) {
      return (await db.all<EntryRow>('SELECT * FROM time_entries WHERE batch_id = ? ORDER BY seq', [batchId])).map(
        toEntry,
      );
    },

    async recordAttempt(batchId: string, nowMs: number, error: string, nextAttemptAtMs: number) {
      await db.run(
        `UPDATE sync_batches SET attempts = attempts + 1, last_attempt_at_ms = ?, last_error = ?, next_attempt_at_ms = ?
         WHERE id = ?`,
        [nowMs, error, nextAttemptAtMs, batchId],
      );
    },

    async applyResult(batchId: string, res: SyncBatchResponse, nowMs: number) {
      await db.transaction(async (tx) => {
        for (const r of res.results) {
          await tx.run(
            `UPDATE time_entries SET status = ?, result = ?, reject_reason = ?, synced_at_ms = ? WHERE id = ? AND batch_id = ?`,
            [r.status === 'rejected' ? 'rejected' : 'synced', r.status, r.reason, nowMs, r.id, batchId],
          );
        }
        await tx.run(
          `UPDATE sync_batches SET status = 'done', acked_at_ms = ?, server_received_at = ?, clock_skew_ms = ?,
             accepted_count = ?, duplicate_count = ?, rejected_count = ?, last_attempt_at_ms = ?, next_attempt_at_ms = NULL,
             last_error = NULL, attempts = attempts + 1
           WHERE id = ?`,
          [
            nowMs,
            res.receivedAt,
            res.clockSkewMs,
            res.counts.accepted,
            res.counts.duplicate,
            res.counts.rejected,
            nowMs,
            batchId,
          ],
        );
      });
    },

    async failBatch(batchId: string, error: string, nowMs: number) {
      await db.transaction(async (tx) => {
        await tx.run(
          `UPDATE time_entries SET status = 'rejected', result = 'rejected', reject_reason = 'BATCH_REJECTED' WHERE batch_id = ?`,
          [batchId],
        );
        await tx.run(
          `UPDATE sync_batches SET status = 'failed', last_error = ?, last_attempt_at_ms = ?, attempts = attempts + 1,
             next_attempt_at_ms = NULL WHERE id = ?`,
          [error, nowMs, batchId],
        );
      });
    },

    async retryRejected(ids: string[]) {
      if (!ids.length) return 0;
      const r = await db.run(
        `UPDATE time_entries SET status = 'pending', batch_id = NULL, result = NULL, reject_reason = NULL
         WHERE status = 'rejected' AND id IN (${placeholders(ids.length)})`,
        ids,
      );
      return r.changes;
    },

    async discardRejected(ids: string[]) {
      if (!ids.length) return 0;
      return (
        await db.run(`DELETE FROM time_entries WHERE status = 'rejected' AND id IN (${placeholders(ids.length)})`, ids)
      ).changes;
    },

    async listBatches(limit = 200) {
      return (await db.all<BatchRow>('SELECT * FROM sync_batches ORDER BY created_at_ms DESC LIMIT ?', [limit])).map(
        toBatch,
      );
    },

    async getBatch(id: string) {
      const b = await db.first<BatchRow>('SELECT * FROM sync_batches WHERE id = ?', [id]);
      if (!b) return null;
      return { batch: toBatch(b), entries: await this.entriesOf(id) };
    },

    async prune(beforeMs: number) {
      await db.transaction(async (tx) => {
        await tx.run(`DELETE FROM time_entries WHERE status = 'synced' AND synced_at_ms < ?`, [beforeMs]);
        await tx.run(
          `DELETE FROM sync_batches WHERE status IN ('done', 'failed') AND COALESCE(acked_at_ms, last_attempt_at_ms) < ?
             AND NOT EXISTS (SELECT 1 FROM time_entries t WHERE t.batch_id = sync_batches.id)`,
          [beforeMs],
        );
      });
    },
  };
}

export type TimeEntriesRepository = ReturnType<typeof createTimeEntriesRepository>;
```

A retried rejected entry keeps nothing pointing at its old batch (`batch_id = NULL`), so the old batch can be pruned.
The entry's `id` stays the same, so if the server had in fact stored it, the next batch gets `duplicate`.

- [ ] **Step 4: Run** `pnpm --filter mobile test -- time-entries-repository` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): add the local time entries repository on SQLite`

### Task C3: API client and mock for pairing and sync

**Files:**

- Modify: `apps/mobile/src/services/api/client.ts`, `apps/mobile/src/services/api/mock.ts`
- Test: `apps/mobile/src/services/api/mock.test.ts`

**Interfaces:**

- Produces: `api.pair(body: PairDeviceBody)`, `api.syncBatch(deviceToken, body: SyncBatchBody)`;
  `MockControls` gains `issuePairingCode(supportPointId?: string): string`, `dropNextResponse: boolean` (the server
  stores the batch, then the transport throws a network error) and `failNextWith: { status: number; code: string } | null`,
  plus `stored(): { batches: string[]; entries: string[] }`.

- [ ] **Step 1: Failing test**

```ts
// apps/mobile/src/services/api/mock.test.ts
import { randomUUID } from 'node:crypto';
import { createApiClient } from './client';
import { ApiError } from './errors';
import { createMockTransport } from './mock';

function setup() {
  const transport = createMockTransport();
  return { transport, api: createApiClient({ transport, baseUrl: 'http://mock', appHeader: 'ios/0.1.0+1' }) };
}

it('pairs with an issued code once', async () => {
  const { transport, api } = setup();
  const code = transport.controls.issuePairingCode();
  const res = await api.pair({ code: code.toLowerCase() });
  expect(res.device.status).toBe('active');
  await expect(api.pair({ code })).rejects.toMatchObject({ code: 'PAIRING_CODE_INVALID' });
});

it('stores a batch once even when the response is lost', async () => {
  const { transport, api } = setup();
  const { deviceToken, device, supportPoint } = await api.pair({ code: transport.controls.issuePairingCode() });
  const body = {
    id: randomUUID(),
    sentAt: new Date().toISOString(),
    queueSize: 0,
    entries: [
      {
        id: randomUUID(),
        employeeId: 'c3a1b2d4-0000-4000-8000-000000000001',
        employeeCode: 1001,
        supportPointId: supportPoint.id,
        recordedDeviceId: device.id,
        recordedAt: new Date().toISOString(),
        tzOffsetMinutes: -180,
        sequence: 1,
      },
    ],
  };
  transport.controls.dropNextResponse = true;
  await expect(api.syncBatch(deviceToken, body)).rejects.toBeInstanceOf(ApiError);
  const res = await api.syncBatch(deviceToken, body);
  expect(res.replayed).toBe(true);
  expect(transport.controls.stored().entries).toHaveLength(1);
});
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** In the client:
      `pair: (body: PairDeviceBody) => call('POST', '/device/pair', pairDeviceResponse, { body })` and
      `syncBatch: (deviceToken: string, body: SyncBatchBody) => call('POST', '/device/sync-batches', syncBatchResponse, { token: deviceToken, body })`.
      In the mock, add a `pairings` map (code → supportPointId) and the routes `POST /device/pair` (normalizes with
      `normalizePairingCode`, single use, issues `mock-device:<id>:<version>`) and `POST /device/sync-batches`. The sync
      route checks the token like `GET /device/employees`, keeps `batches: Map<id, SyncBatchResponse>` and
      `entries: Map<id, employeeId>`, replays a known batch id, marks an entry `duplicate` when its id is already
      stored and `rejected/EMPLOYEE_NOT_FOUND` when its employee is not in `EMPLOYEES`, and honours `failNextWith`. When
      `dropNextResponse` is set, the handler stores everything first and then throws `TypeError('Network request
failed')`. `GET /device/employees` returns all `EMPLOYEES` (D3). Keep the stage-1 routes until C4 removes their
      callers.
- [ ] **Step 4: Run** `pnpm --filter mobile test` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): add pairing and batch upload to the api client and mock`

### Task C4: Pairing replaces the admin login

**Files:**

- Create: `apps/mobile/src/features/pairing/view/pair-screen.tsx`, `apps/mobile/app/pair.tsx`
- Modify: `apps/mobile/src/features/device-setup/viewmodel/createDeviceStore.ts` (replace `loadSupportPoints`/`assign`
  with `pair(code)`), its test, `apps/mobile/app/_layout.tsx` (routes), `apps/mobile/app/index.tsx`
- Delete: `src/features/admin-session/**`, `src/features/device-setup/view/support-point-picker-screen.tsx`,
  `app/setup.tsx`, `src/features/device-setup/model/device-name*` (the admin names the device now), and the mock's
  `POST /auth/login`, `GET /support-points` and `POST /devices` routes
- Test: `createDeviceStore.test.ts` (rewrite), `src/features/pairing/view/pair-screen.test.tsx`

**Interfaces:**

- Produces: `DeviceState.pair(code: string): Promise<boolean>`, `DeviceState.pairing: boolean`; `deviceRevoked`
  and `deviceReset` signals are unchanged; routes are `/pair` (unpaired) and `/punch` (paired).

- [ ] **Step 1: Failing store test** (replace the file's body; same `setup()` minus the admin store):

```ts
it('pairs with a code, stores the token and downloads the company employees', async () => {
  const s = setup();
  const code = s.transport.controls.issuePairingCode();
  expect(await s.device.getState().pair(code)).toBe(true);
  expect(s.device.getState().status).toBe('assigned');
  expect(await vault.get('device.token')).toMatch(/^mock-device:/);
  expect(s.employees.getState().employees.length).toBeGreaterThan(2);
});

it('shows the API message for a bad code and stays unassigned', async () => {
  const s = setup();
  expect(await s.device.getState().pair('AAAA-AAAA')).toBe(false);
  expect(s.device.getState()).toMatchObject({ status: 'unassigned', error: expect.stringMatching(/not valid/) });
});

it('keeps the device id across a revocation so the next pairing can show history', async () => {
  const s = setup();
  await s.device.getState().pair(s.transport.controls.issuePairingCode());
  const id = s.device.getState().deviceId;
  s.transport.controls.revokeDevices();
  await s.employees.getState().download();
  expect(s.device.getState().status).toBe('unassigned');
  expect(s.device.getState().deviceId).toBe(id);
});
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `pair`:

```ts
        async pair(code) {
          if (get().pairing) return false;
          set({ pairing: true, error: null });
          try {
            const res = await deps.api.pair({ code });
            await deps.vault.set('device.token', res.deviceToken);
            set({
              status: 'assigned', pairing: false, deviceId: res.device.id,
              assignment: { supportPointId: res.supportPoint.id, supportPointName: res.supportPoint.name,
                deviceName: res.device.name, assignedAt: res.device.pairedAt ?? res.device.assignedAt },
            });
            await deps.onAssigned();
            return true;
          } catch (err) {
            set({ pairing: false, error: errorMessage(err) });
            return false;
          }
        },
```

`deps.api` becomes `Pick<ApiClient, 'pair'>`. The employees store now also updates the assignment's point when the
downloaded `supportPoint` differs (the admin moved the device): `createEmployeesStore` gets an
`onSupportPoint(sp: SupportPoint)` dependency, and `useEmployeesStore` wires it to a new
`useDeviceStore.getState().updatePoint(sp)`.

- [ ] **Step 4: Pair screen** (view only): a title "Pair this phone"; an explanation "In the admin panel, open
      Devices → Register device and type the code shown there."; one `Field` with `autoCapitalize="characters"`,
      `autoCorrect={false}`, `maxLength={9}`; a `Button` "Pair" disabled while `pairing`; `ErrorText`; and, when the
      sync counts (Task C6) report pending entries, a note "N entries are waiting on this phone. They upload after it is
      paired." UI test: typing a code and pressing Pair calls the store; an error renders.
- [ ] **Step 5: Routes.** `_layout.tsx`: `type Route = '/pair' | '/punch'`; the target is `status === 'assigned' ? '/punch' : '/pair'`, and
      screens under `/punch`, `/device`, `/pending`, `/batches`, `/employees` are allowed while assigned (redirect
      only when the current first segment is `pair` and the device is assigned, or a paired-only route and it is not).
      `app/index.tsx` redirects to `/pair` (a thin `<Redirect href="/pair" />`). Until Task C8 adds the punch screen,
      point `/punch` at the existing employees screen so this commit stays usable.
- [ ] **Step 6: Run** `pnpm --filter mobile test && pnpm --filter mobile typecheck && pnpm --filter mobile lint` → PASS.
- [ ] **Step 7: Commit** `feat(mobile)!: pair the phone with a code from the admin panel` with footer
      `BREAKING CHANGE: phones set up with the admin login keep working; new phones pair with a code from Devices → Register device.`
      Phones paired before keep their token, since the API still accepts it, so operators only need to act for new phones.

### Task C5: Punch model and store

**Files:**

- Create: `apps/mobile/src/features/punch/model/keypad.ts`, `keypad.test.ts`,
  `apps/mobile/src/features/punch/viewmodel/createPunchStore.ts`, `createPunchStore.test.ts`, `usePunchStore.ts`
- Create: `apps/mobile/src/features/punch/model/local-time.ts` (ISO with offset), `local-time.test.ts`

**Interfaces:**

- Consumes: `TimeEntriesRepository` (C2), `EmployeesState.employees` (with `code`), `DeviceState.assignment/deviceId`.
- Produces:

```ts
// keypad.ts
export const MAX_DIGITS = 4;
export const REPEAT_WINDOW_MS = 60_000;
export const CONFIRMATION_MS = 4_000;
export function pressDigit(current: string, d: string): string; // ignores beyond 4 digits
export function backspace(current: string): string;
export function parseCode(input: string): number | null; // '0042' → 42; '' → null
export function indexByCode(employees: Employee[]): Map<number, Employee>;
// local-time.ts
export function localIso(date: Date): { iso: string; offsetMinutes: number }; // '2026-12-18T08:01:00.000-03:00', -180
// createPunchStore.ts
export type PunchOutcome =
  | { kind: 'recorded'; entryId: string; employeeName: string; recordedAt: string }
  | { kind: 'repeat'; employeeName: string; recordedAt: string }
  | { kind: 'unknown'; code: number; refreshing: boolean };
export interface PunchState {
  input: string;
  outcome: PunchOutcome | null;
  busy: boolean;
  press(d: string): void;
  erase(): void;
  submit(): Promise<void>;
  undo(): Promise<void>;
  dismiss(): void;
}
export function createPunchStore(deps: {
  repo: Pick<TimeEntriesRepository, 'insert' | 'lastForEmployee' | 'undo'>;
  getEmployees: () => Employee[];
  getAssignment: () => { deviceId: string; supportPointId: string } | null;
  refreshEmployees: () => Promise<void>; // employees store download()
  isProbablyOnline: () => boolean; // sync store: last call did not fail at the network level
  onRecorded: () => void; // sync store: schedule a flush after the undo window
  now: () => Date;
  uuid: () => string; // expo-crypto randomUUID
}): StoreApi<PunchState>;
```

- [ ] **Step 1: Failing tests**

```ts
// keypad.test.ts
import { backspace, indexByCode, parseCode, pressDigit } from './keypad';
it('caps at 4 digits and parses as an integer', () => {
  expect(['1', '2', '3', '4', '5'].reduce(pressDigit, '')).toBe('1234');
  expect(backspace('12')).toBe('1');
  expect(parseCode('0042')).toBe(42);
  expect(parseCode('')).toBeNull();
});
it('indexes employees by code', () => {
  const map = indexByCode([{ id: 'a', code: 7 } as never]);
  expect(map.get(7)?.id).toBe('a');
});
```

```ts
// local-time.test.ts: TZ is pinned for this test
import { localIso } from './local-time';
it('formats with the local offset', () => {
  const prev = process.env.TZ;
  process.env.TZ = 'America/Sao_Paulo';
  try {
    expect(localIso(new Date('2026-12-18T11:01:00.000Z'))).toEqual({
      iso: '2026-12-18T08:01:00.000-03:00',
      offsetMinutes: -180,
    });
  } finally {
    process.env.TZ = prev;
  }
});
```

If changing `process.env.TZ` at runtime has no effect in Jest on Linux CI, set `process.env.TZ = 'America/Sao_Paulo'`
at the top of `test/logic-setup.js` for all logic tests instead.

```ts
// createPunchStore.test.ts
import { migrate } from '@/services/database/migrate';
import { openNodeDatabase } from '../../../../test/node-sqlite-database';
import { createTimeEntriesRepository } from '@/features/time-entries/model/time-entries-repository';
import { createPunchStore } from './createPunchStore';

const ANA = {
  id: 'emp-ana',
  supportPointId: 'sp',
  name: 'Ana Souza',
  code: 42,
  registration: '1',
  role: null,
  active: true,
};

async function setup(over: Partial<Parameters<typeof createPunchStore>[0]> = {}) {
  const db = openNodeDatabase();
  await migrate(db);
  const repo = createTimeEntriesRepository(db);
  let clock = new Date('2026-12-18T11:00:00Z');
  let n = 0;
  const recorded = jest.fn();
  const refresh = jest.fn(async () => undefined);
  const store = createPunchStore({
    repo,
    getEmployees: () => [ANA],
    getAssignment: () => ({ deviceId: 'dev', supportPointId: 'sp' }),
    refreshEmployees: refresh,
    isProbablyOnline: () => true,
    onRecorded: recorded,
    now: () => clock,
    uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    ...over,
  });
  const type = async (code: string) => {
    for (const d of code) store.getState().press(d);
    await store.getState().submit();
  };
  return { store, repo, type, recorded, refresh, tick: (ms: number) => (clock = new Date(clock.getTime() + ms)) };
}

it('records a known code and shows the name', async () => {
  const s = await setup();
  await s.type('0042');
  expect(s.store.getState().outcome).toMatchObject({ kind: 'recorded', employeeName: 'Ana Souza' });
  expect(s.store.getState().input).toBe('');
  expect(await s.repo.counts()).toEqual({ pending: 1, inBatch: 0, rejected: 0 });
  expect(s.recorded).toHaveBeenCalledTimes(1);
});

it('ignores a repeat within 60 s and records after', async () => {
  const s = await setup();
  await s.type('42');
  s.tick(30_000);
  await s.type('42');
  expect(s.store.getState().outcome).toMatchObject({ kind: 'repeat' });
  s.tick(31_000);
  await s.type('42');
  expect(s.store.getState().outcome).toMatchObject({ kind: 'recorded' });
  expect((await s.repo.counts()).pending).toBe(2);
});

it('refuses an unknown code, records nothing and refreshes when online', async () => {
  const s = await setup();
  await s.type('9');
  expect(s.store.getState().outcome).toEqual({ kind: 'unknown', code: 9, refreshing: true });
  expect(s.refresh).toHaveBeenCalled();
  expect((await s.repo.counts()).pending).toBe(0);
});

it('does not refresh an unknown code while offline', async () => {
  const s = await setup({ isProbablyOnline: () => false });
  await s.type('9');
  expect(s.store.getState().outcome).toEqual({ kind: 'unknown', code: 9, refreshing: false });
});

it('undo removes the entry it just recorded', async () => {
  const s = await setup();
  await s.type('42');
  await s.store.getState().undo();
  expect((await s.repo.counts()).pending).toBe(0);
  expect(s.store.getState().outcome).toBeNull();
});

it('ignores submit with an empty input or while busy', async () => {
  const s = await setup();
  await s.store.getState().submit();
  expect(s.store.getState().outcome).toBeNull();
});
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**

```ts
// keypad.ts
import type { Employee } from '@repo/api-contract';
export const MAX_DIGITS = 4;
export const REPEAT_WINDOW_MS = 60_000;
export const CONFIRMATION_MS = 4_000;
export const pressDigit = (current: string, d: string) =>
  /^\d$/.test(d) && current.length < MAX_DIGITS ? current + d : current;
export const backspace = (current: string) => current.slice(0, -1);
export const parseCode = (input: string) => (/^\d{1,4}$/.test(input) ? Number(input) : null);
export const indexByCode = (employees: Employee[]) => new Map(employees.map((e) => [e.code, e]));
```

```ts
// local-time.ts
const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0');
/** Wall-clock ISO 8601 with the phone's UTC offset, e.g. 2026-12-18T08:01:00.000-03:00. */
export function localIso(date: Date): { iso: string; offsetMinutes: number } {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const iso =
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}` +
    `${sign}${pad(Math.trunc(offsetMinutes / 60))}:${pad(offsetMinutes % 60)}`;
  return { iso, offsetMinutes };
}
```

```ts
// createPunchStore.ts
// The keypad viewmodel. The entry is in SQLite BEFORE the screen confirms it (spec §7.3).
import type { Employee } from '@repo/api-contract';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { TimeEntriesRepository } from '@/features/time-entries/model/time-entries-repository';
import { backspace, indexByCode, parseCode, pressDigit, REPEAT_WINDOW_MS } from '../model/keypad';
import { localIso } from '../model/local-time';

// (PunchOutcome / PunchState types as in Interfaces)

export function createPunchStore(deps: PunchDeps): StoreApi<PunchState> {
  return createStore<PunchState>()((set, get) => ({
    input: '',
    outcome: null,
    busy: false,
    press: (d) => set({ input: pressDigit(get().input, d), outcome: null }),
    erase: () => set({ input: backspace(get().input) }),
    dismiss: () => set({ outcome: null }),

    async submit() {
      const code = parseCode(get().input);
      const assignment = deps.getAssignment();
      if (code === null || get().busy || !assignment) return;
      set({ busy: true });
      try {
        const employee = indexByCode(deps.getEmployees()).get(code);
        if (!employee) {
          const refreshing = deps.isProbablyOnline();
          if (refreshing) void deps.refreshEmployees();
          set({ input: '', outcome: { kind: 'unknown', code, refreshing } });
          return;
        }
        const now = deps.now();
        const last = await deps.repo.lastForEmployee(employee.id, now.getTime() - REPEAT_WINDOW_MS);
        if (last) {
          set({ input: '', outcome: { kind: 'repeat', employeeName: employee.name, recordedAt: last.recordedAt } });
          return;
        }
        const { iso, offsetMinutes } = localIso(now);
        const entry = await deps.repo.insert({
          id: deps.uuid(),
          employeeId: employee.id,
          employeeCode: employee.code,
          employeeName: employee.name,
          supportPointId: assignment.supportPointId,
          deviceId: assignment.deviceId,
          recordedAt: iso,
          recordedAtMs: now.getTime(),
          tzOffsetMinutes: offsetMinutes,
        });
        set({
          input: '',
          outcome: { kind: 'recorded', entryId: entry.id, employeeName: employee.name, recordedAt: iso },
        });
        deps.onRecorded();
      } finally {
        set({ busy: false });
      }
    },

    async undo() {
      const o = get().outcome;
      if (o?.kind !== 'recorded') return;
      await deps.repo.undo(o.entryId);
      set({ outcome: null });
    },
  }));
}
```

The `employees` store is persisted in MMKV and can hold up to 10 000 rows, so `indexByCode` runs on each
submit (well under 1 ms for 10 000). Memoize it on the array identity if profiling ever shows it.
`usePunchStore.ts` wires `getDatabase()` lazily: `repo` methods `await getDatabase()` through a small
`lazyRepository()` helper in `src/features/time-entries/model/lazy-repository.ts`, which returns a
`TimeEntriesRepository` whose every method first awaits the singleton. It wires `useEmployeesStore`,
`useDeviceStore`, `useSyncStore` (C6) and `Crypto.randomUUID`, and exposes `usePunchStore = <T>(sel) => useStore(store, sel)`.

- [ ] **Step 4: Run** `pnpm --filter mobile test -- punch` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): record punches by code into the local queue`

### Task C6: Sync engine

**Files:**

- Create: `apps/mobile/src/features/sync/model/backoff.ts`, `backoff.test.ts`,
  `apps/mobile/src/features/sync/viewmodel/createSyncStore.ts`, `createSyncStore.test.ts`, `useSyncStore.ts`

**Interfaces:**

- Consumes: `TimeEntriesRepository` (C2), `api.syncBatch` (C3), `deviceRevoked` signal, `vault`.
- Produces:

```ts
// backoff.ts
export const BACKOFF_BASE_MS = 5_000;
export const BACKOFF_MAX_MS = 15 * 60_000;
export function backoffDelay(attempts: number, random: () => number = Math.random): number; // attempts ≥ 1
// createSyncStore.ts
export const UNDO_WINDOW_MS = 10_000;
export const PERIODIC_MS = 5 * 60_000;
export const RETENTION_MS = 30 * 24 * 60 * 60_000;
export interface SyncState {
  counts: QueueCounts;
  syncing: boolean;
  lastError: string | null;
  lastSyncAtMs: number | null;
  nextAttemptAtMs: number | null;
  clockSkewMs: number | null;
  networkOk: boolean;
  unsynced: LocalEntry[];
  batches: LocalBatch[];
  batchDetail: { batch: LocalBatch; entries: LocalEntry[] } | null;
  refresh(): Promise<void>; // counts from SQLite
  /** `force` skips the backoff wait (foreground, after a punch, "Sync now"); timers call it without. */
  flush(opts?: { force?: boolean }): Promise<void>;
  schedule(delayMs: number): void; // one pending timer at most; earliest wins
  loadUnsynced(): Promise<void>;
  loadBatches(): Promise<void>;
  loadBatch(id: string): Promise<void>;
  retry(ids: string[]): Promise<void>;
  discard(ids: string[]): Promise<void>;
  noteServerTime(serverIso: string, localMs: number): void; // phone-side clock cue
}
export function createSyncStore(deps: {
  repo: TimeEntriesRepository;
  api: Pick<ApiClient, 'syncBatch'>;
  getDeviceToken: () => Promise<string | null>;
  now: () => number;
  uuid: () => string;
  timers: { set(fn: () => void, ms: number): unknown; clear(handle: unknown): void };
  onSynced?: () => void; // refresh employees after a successful sync
}): StoreApi<SyncState>;
```

- [ ] **Step 1: Failing tests**

```ts
// backoff.test.ts
import { BACKOFF_MAX_MS, backoffDelay } from './backoff';
it('doubles from 5 s, caps at 15 min, jitters ±20 %', () => {
  expect(backoffDelay(1, () => 0.5)).toBe(5_000);
  expect(backoffDelay(2, () => 0.5)).toBe(10_000);
  expect(backoffDelay(20, () => 0.5)).toBe(BACKOFF_MAX_MS);
  expect(backoffDelay(1, () => 0)).toBe(4_000);
  expect(backoffDelay(1, () => 1)).toBe(6_000);
});
```

```ts
// createSyncStore.test.ts
import { randomUUID } from 'node:crypto';
import { createApiClient } from '@/services/api/client';
import { createMockTransport } from '@/services/api/mock';
import { migrate } from '@/services/database/migrate';
import { deviceRevoked } from '@/services/signal';
import { createTimeEntriesRepository } from '@/features/time-entries/model/time-entries-repository';
import { openNodeDatabase } from '../../../../test/node-sqlite-database';
import { createSyncStore, UNDO_WINDOW_MS } from './createSyncStore';

const ANA = 'c3a1b2d4-0000-4000-8000-000000000001'; // mock employee

async function setup() {
  const transport = createMockTransport();
  const api = createApiClient({ transport, baseUrl: 'http://mock', appHeader: 'ios/0.1.0+1' });
  const paired = await api.pair({ code: transport.controls.issuePairingCode() });
  const db = openNodeDatabase();
  await migrate(db);
  const repo = createTimeEntriesRepository(db);
  let now = 1_000_000;
  const timers: { fn: () => void; at: number }[] = [];
  const store = createSyncStore({
    repo,
    api,
    getDeviceToken: async () => paired.deviceToken,
    now: () => now,
    uuid: randomUUID,
    timers: { set: (fn, ms) => timers.push({ fn, at: now + ms }), clear: () => undefined },
  });
  const punch = (employeeId = ANA) =>
    repo.insert({
      id: randomUUID(),
      employeeId,
      employeeCode: 1001,
      employeeName: 'Ana',
      supportPointId: paired.supportPoint.id,
      deviceId: paired.device.id,
      recordedAt: new Date(now).toISOString(),
      recordedAtMs: now,
      tzOffsetMinutes: -180,
    });
  return { transport, repo, store, punch, advance: (ms: number) => (now += ms), timers };
}

it('uploads entries older than the undo window and marks them synced', async () => {
  const s = await setup();
  await s.punch();
  await s.store.getState().flush();
  expect(s.transport.controls.stored().entries).toHaveLength(0); // still inside the undo window
  s.advance(UNDO_WINDOW_MS + 1);
  await s.store.getState().flush();
  expect(s.transport.controls.stored().entries).toHaveLength(1);
  expect(s.store.getState().counts).toEqual({ pending: 0, inBatch: 0, rejected: 0 });
});

it('keeps entries while offline, retries with backoff, then uploads once', async () => {
  const s = await setup();
  await s.punch();
  s.advance(UNDO_WINDOW_MS + 1);
  s.transport.controls.offline = true;
  await s.store.getState().flush();
  expect(s.store.getState()).toMatchObject({ networkOk: false, counts: { pending: 0, inBatch: 1, rejected: 0 } });
  expect(s.store.getState().nextAttemptAtMs).toBeGreaterThan(0);
  s.transport.controls.offline = false;
  await s.store.getState().flush({ force: true });
  expect(s.transport.controls.stored().entries).toHaveLength(1);
});

it('resends the same batch after a lost response and does not duplicate', async () => {
  const s = await setup();
  await s.punch();
  s.advance(UNDO_WINDOW_MS + 1);
  s.transport.controls.dropNextResponse = true;
  await s.store.getState().flush();
  await s.store.getState().flush({ force: true });
  expect(s.transport.controls.stored()).toMatchObject({ batches: [expect.any(String)], entries: [expect.any(String)] });
  expect(s.store.getState().counts.inBatch).toBe(0);
});

it('stops and keeps entries when the device is revoked', async () => {
  const s = await setup();
  const revoked = jest.fn();
  const off = deviceRevoked.subscribe(revoked);
  await s.punch();
  s.advance(UNDO_WINDOW_MS + 1);
  s.transport.controls.revokeDevices();
  await s.store.getState().flush();
  off();
  expect(revoked).toHaveBeenCalled();
  expect(s.store.getState().counts.inBatch).toBe(1);
});

it('fails the batch on a 400 and does not retry it automatically', async () => {
  const s = await setup();
  await s.punch();
  s.advance(UNDO_WINDOW_MS + 1);
  s.transport.controls.failNextWith = { status: 400, code: 'BAD_REQUEST' };
  await s.store.getState().flush();
  expect(s.store.getState().counts.rejected).toBe(1);
  await s.store.getState().flush();
  expect(s.transport.controls.stored().entries).toHaveLength(0);
});

it('sends more than 200 entries in several batches', async () => {
  const s = await setup();
  for (let i = 0; i < 205; i++) await s.punch();
  s.advance(UNDO_WINDOW_MS + 1);
  await s.store.getState().flush();
  expect(s.transport.controls.stored().batches).toHaveLength(2);
  expect(s.transport.controls.stored().entries).toHaveLength(205);
});

it('never runs two flushes at once', async () => {
  const s = await setup();
  await s.punch();
  s.advance(UNDO_WINDOW_MS + 1);
  await Promise.all([s.store.getState().flush(), s.store.getState().flush(), s.store.getState().flush()]);
  expect(s.transport.controls.stored().batches).toHaveLength(1);
});

it('does not touch SQLite on a device reset', async () => {
  const s = await setup();
  await s.punch();
  const { deviceReset } = await import('@/services/signal');
  deviceReset.emit();
  await s.store.getState().refresh();
  expect(s.store.getState().counts.pending).toBe(1);
});
```

- [ ] **Step 2: Run** → FAIL.

- [ ] **Step 3: Implement**

```ts
// backoff.ts
export const BACKOFF_BASE_MS = 5_000;
export const BACKOFF_MAX_MS = 15 * 60_000;
/** min(15 min, 5 s × 2^(attempts−1)) ± 20 % jitter; the cap applies after jitter. */
export function backoffDelay(attempts: number, random: () => number = Math.random): number {
  const raw = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1));
  return Math.min(BACKOFF_MAX_MS, Math.round(raw * (0.8 + 0.4 * random())));
}
```

```ts
// createSyncStore.ts
// Uploads the SQLite queue in idempotent batches (spec §7.6). Rules from deploy-kit's offline queue:
// network error → stop the pass, retry later with backoff; definitive refusal → never blocks the rest;
// single-flight flush. A device reset or revocation never deletes entries.
import { SYNC_BATCH_MAX_ENTRIES } from '@repo/api-contract';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { ApiClient } from '@/services/api/client';
import { ApiError, errorMessage } from '@/services/api/errors';
import { deviceRevoked } from '@/services/signal';
import type {
  LocalBatch,
  LocalEntry,
  QueueCounts,
  TimeEntriesRepository,
} from '@/features/time-entries/model/time-entries-repository';
import { backoffDelay } from '../model/backoff';

export const UNDO_WINDOW_MS = 10_000;
export const PERIODIC_MS = 5 * 60_000;
export const RETENTION_MS = 30 * 24 * 60 * 60_000;

const isNetwork = (err: unknown) => err instanceof ApiError && (err.code === 'NETWORK' || err.status === 0);
const isRetryable = (err: unknown) =>
  isNetwork(err) ||
  (err instanceof ApiError && (err.status >= 500 || err.status === 429)) ||
  !(err instanceof ApiError);

export function createSyncStore(deps: SyncDeps): StoreApi<SyncState> {
  let inFlight: Promise<void> | null = null;
  let rerun = false;
  let forceNext = false;
  let timer: { handle: unknown; at: number } | null = null;

  const store = createStore<SyncState>()((set, get) => ({
    counts: { pending: 0, inBatch: 0, rejected: 0 },
    syncing: false,
    lastError: null,
    lastSyncAtMs: null,
    nextAttemptAtMs: null,
    clockSkewMs: null,
    networkOk: true,
    unsynced: [],
    batches: [],
    batchDetail: null,

    async refresh() {
      set({ counts: await deps.repo.counts() });
    },

    flush(opts) {
      if (opts?.force) forceNext = true;
      if (inFlight) {
        rerun = true;
        return inFlight;
      }
      inFlight = (async () => {
        do {
          rerun = false;
          const force = forceNext;
          forceNext = false;
          await run(force);
        } while (rerun);
      })().finally(() => {
        inFlight = null;
      });
      return inFlight;
    },

    schedule(delayMs) {
      const at = deps.now() + delayMs;
      if (timer && timer.at <= at) return;
      if (timer) deps.timers.clear(timer.handle);
      timer = {
        at,
        handle: deps.timers.set(() => {
          timer = null;
          void get().flush();
        }, delayMs),
      };
    },

    async loadUnsynced() {
      set({ unsynced: await deps.repo.listUnsynced() });
    },
    async loadBatches() {
      set({ batches: await deps.repo.listBatches() });
    },
    async loadBatch(id) {
      set({ batchDetail: await deps.repo.getBatch(id) });
    },
    async retry(ids) {
      await deps.repo.retryRejected(ids);
      await get().refresh();
      await get().loadUnsynced();
      void get().flush();
    },
    async discard(ids) {
      await deps.repo.discardRejected(ids);
      await get().refresh();
      await get().loadUnsynced();
    },
    noteServerTime(serverIso, localMs) {
      set({ clockSkewMs: new Date(serverIso).getTime() - localMs });
    },
  }));

  async function run(force: boolean) {
    const token = await deps.getDeviceToken();
    if (!token) return;
    store.setState({ syncing: true });
    try {
      for (;;) {
        const now = deps.now();
        let batch: LocalBatch | null = await deps.repo.openBatch();
        if (!force && batch?.nextAttemptAtMs && batch.nextAttemptAtMs > now) {
          store.getState().schedule(batch.nextAttemptAtMs - now); // still in backoff: wait for the timer
          break;
        }
        force = false; // only the first attempt of a pass skips the wait
        batch ??= await deps.repo.buildBatch(deps.uuid(), now, now - UNDO_WINDOW_MS, SYNC_BATCH_MAX_ENTRIES);
        if (!batch) {
          const { pending } = await deps.repo.counts();
          if (pending) store.getState().schedule(UNDO_WINDOW_MS); // entries still inside the undo window
          break;
        }
        const entries = await deps.repo.entriesOf(batch.id);
        const counts = await deps.repo.counts();
        try {
          const res = await deps.api.syncBatch(token, {
            id: batch.id,
            sentAt: new Date(deps.now()).toISOString(),
            queueSize: counts.pending + counts.inBatch - entries.length,
            entries: entries.map(toUpload),
          });
          await deps.repo.applyResult(batch.id, res, deps.now());
          store.setState({ lastSyncAtMs: deps.now(), lastError: null, networkOk: true, nextAttemptAtMs: null });
          store.getState().noteServerTime(res.receivedAt, deps.now());
          deps.onSynced?.();
        } catch (err) {
          if (err instanceof ApiError && err.code === 'DEVICE_REVOKED') {
            store.setState({ lastError: errorMessage(err) });
            deviceRevoked.emit();
            break;
          }
          if (isRetryable(err)) {
            const delay = backoffDelay(batch.attempts + 1);
            await deps.repo.recordAttempt(batch.id, deps.now(), errorMessage(err), deps.now() + delay);
            store.setState({
              lastError: errorMessage(err),
              networkOk: !isNetwork(err),
              nextAttemptAtMs: deps.now() + delay,
            });
            store.getState().schedule(delay);
            break;
          }
          await deps.repo.failBatch(batch.id, errorMessage(err), deps.now()); // 400/413: needs an app update
          store.setState({ lastError: errorMessage(err), networkOk: true });
        }
      }
      await deps.repo.prune(deps.now() - RETENTION_MS);
    } finally {
      store.setState({ syncing: false, counts: await deps.repo.counts() });
    }
  }

  return store;
}

function toUpload(e: LocalEntry) {
  return {
    id: e.id,
    employeeId: e.employeeId,
    employeeCode: e.employeeCode,
    supportPointId: e.supportPointId,
    recordedDeviceId: e.deviceId,
    recordedAt: e.recordedAt,
    tzOffsetMinutes: e.tzOffsetMinutes,
    sequence: e.seq,
  };
}
```

Timer-driven flushes respect `nextAttemptAtMs`. Foreground, post-punch and "Sync now" flushes pass
`{ force: true }` and try at once. In the tests, every flush that simulates "the network came back" uses
`flush({ force: true })`: the offline test and the lost-response test (second call). Check `ApiError.network()` in
`services/api/errors.ts` for the real network error code and use it in `isNetwork`.

`useSyncStore.ts` wires `lazyRepository()`, `api`, `vault.get('device.token')`, `Date.now`, `Crypto.randomUUID`,
`{ set: setTimeout, clear: clearTimeout }` and `onSynced: () => useEmployeesStore.getState().download()` (at most every
30 min: keep `lastEmployeesRefreshMs` in a closure). It subscribes to `appForeground` → `flush({ force: true })`, and
starts a `setInterval(flush, PERIODIC_MS)` on first use. Both live in services/viewmodel code, so no react-native is involved.
The employees store's `download()` also calls `useSyncStore.getState().noteServerTime(res.generatedAt, Date.now())`
through an `onServerTime` dependency.

- [ ] **Step 4: Run** `pnpm --filter mobile test -- sync` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): upload the queue in idempotent batches with backoff`

### Task C7: Screens (punch, device, pending, batches)

**Files:**

- Create: `src/features/punch/view/punch-screen.tsx`, `src/features/punch/view/keypad.tsx`,
  `src/features/punch/view/punch-confirmation.tsx`, `src/features/sync/view/device-screen.tsx`,
  `src/features/sync/view/pending-screen.tsx`, `src/features/sync/view/batches-screen.tsx`,
  `src/features/sync/view/batch-screen.tsx`, `src/features/sync/view/sync-chip.tsx`, `src/features/sync/view/format.ts`
- Modify: `src/features/employees/view/employees-screen.tsx` (code column, Refresh)
- Test: `src/features/punch/view/punch-screen.test.tsx`, `src/features/sync/view/pending-screen.test.tsx`,
  `src/features/sync/model/format.test.ts` (keep `format.ts` in `model/` if it holds no JSX)

**Interfaces:**

- Consumes: `usePunchStore`, `useSyncStore`, `useDeviceStore`, `useEmployeesStore`; `CONFIRMATION_MS`.
- Produces: views only.

- [ ] **Step 1: Failing UI tests**

```tsx
// punch-screen.test.tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PunchScreen } from './punch-screen';

it('types a code, confirms with the name and offers Undo', async () => {
  await render(<PunchScreen />); // ui-setup provides a paired device with the mock employees
  for (const d of ['1', '0', '0', '1']) await fireEvent.press(screen.getByRole('button', { name: d }));
  await fireEvent.press(screen.getByRole('button', { name: 'Record' }));
  expect(await screen.findByText('Ana Souza')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
});

it('says when a code is unknown', async () => {
  await render(<PunchScreen />);
  await fireEvent.press(screen.getByRole('button', { name: '9' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Record' }));
  expect(await screen.findByText(/Code 9 not found/)).toBeTruthy();
});
```

```tsx
// pending-screen.test.tsx: a rejected entry shows its reason and Retry/Discard
import { fireEvent, render, screen } from '@testing-library/react-native';
import { seedRejectedEntry } from '../../../../test/ui-fixtures';
import { PendingScreen } from './pending-screen';

it('lists a rejected entry with its reason and lets the user retry it', async () => {
  await seedRejectedEntry({ employeeName: 'Bruno Lima', reason: 'EMPLOYEE_NOT_FOUND' });
  await render(<PendingScreen />);
  expect(await screen.findByText('Bruno Lima')).toBeTruthy();
  expect(screen.getByText(/Employee not found/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText(/Waiting/)).toBeTruthy();
});
```

`test/ui-fixtures.ts` holds `pairMockDevice()` and `seedRejectedEntry()` against the singletons that `ui-setup.js`
already points at the mock transport and an in-memory `node:sqlite` database.

```ts
// format.test.ts
import { reasonLabel, skewWarning, statusLabel } from './format';
it('labels states and reasons for people', () => {
  expect(statusLabel('in_batch')).toBe('Uploading');
  expect(reasonLabel('BATCH_REJECTED')).toBe('The server refused this upload. Update the app, then retry.');
  expect(skewWarning(12 * 60_000)).toBe("This phone's clock is 12 min behind the server.");
  expect(skewWarning(60_000)).toBeNull();
});
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**

`format.ts` (model):

```ts
import type { EntryStatus } from '@/features/time-entries/model/types';
const STATUS: Record<EntryStatus, string> = {
  pending: 'Waiting',
  in_batch: 'Uploading',
  synced: 'Synced',
  rejected: 'Needs attention',
};
const REASONS: Record<string, string> = {
  EMPLOYEE_NOT_FOUND: 'Employee not found on the server.',
  SUPPORT_POINT_NOT_FOUND: 'Support point not found on the server.',
  ID_CONFLICT: 'Conflicts with another entry on the server.',
  BATCH_REJECTED: 'The server refused this upload. Update the app, then retry.',
};
export const statusLabel = (s: EntryStatus) => STATUS[s];
export const reasonLabel = (r: string | null) => (r ? (REASONS[r] ?? r) : '');
export function skewWarning(skewMs: number | null): string | null {
  if (skewMs === null || Math.abs(skewMs) <= 5 * 60_000) return null;
  const min = Math.round(Math.abs(skewMs) / 60_000);
  return `This phone's clock is ${min} min ${skewMs > 0 ? 'behind' : 'ahead of'} the server.`;
}
```

Views (NativeWind classes with `app-*` tokens only, `Screen` wrapper, `Button` from `src/ui`):

- `Keypad`: a 3×4 grid `1 2 3 / 4 5 6 / 7 8 9 / ⌫ 0 ✓`, each a `Pressable` with `accessibilityRole="button"` and
  `accessibilityLabel` (`'1'`…, `'Erase'`, `'Record'`), min 72 pt tall.
- `PunchScreen`: header with the point name and `SyncChip`, a live clock (`useSyncExternalStore` over a 1 s ticker,
  no effect `setState`), the 4-slot code display, `Keypad`, and `PunchConfirmation` overlaying while `outcome` is set.
- `PunchConfirmation`: recorded → name large + time + "Recorded" + `Button` "Undo"; repeat → "Already recorded at
  08:01"; unknown → "Code N not found" + (refreshing ? "Updating the list… try again in a moment" : "Ask your
  supervisor"). It auto-dismisses after `CONFIRMATION_MS` via `setTimeout` in an effect whose cleanup clears it
  (allowed: the effect does not set state synchronously).
- `SyncChip`: "All synced", "N waiting", "N waiting · offline" (when `!networkOk`) or "N need attention"; tapping it
  opens `/device`.
- `DeviceScreen`: point, device name, app version, last sync (relative), waiting/rejected counts, `skewWarning`,
  `Button` "Sync now" (`flush({ force: true })`), links to Pending entries, Upload history, Employees,
  and a line "Removing the app deletes entries that were not uploaded."
- `PendingScreen`: `loadUnsynced()` on focus (an effect in the view), a `FlatList` of rows (name, code, local time,
  `statusLabel`, `reasonLabel`), and on rejected rows `Retry` / `Discard` (Discard asks first through the in-app
  `ConfirmSheet` component, never `Alert.alert`, so tests and dialogs don't block). Empty state: "Nothing waiting.
  Every entry is on the server."
- `BatchesScreen`: `FlatList` of batches (created time, status, entries, accepted/duplicate/rejected, attempts,
  last error) → `/batches/[id]`. `BatchScreen`: the batch facts and its entries with per-entry `result`.
- Employees screen: show `code` (mono) before the name; a "Refresh" button calling `download()`.

- [ ] **Step 4: Run** `pnpm --filter mobile test && pnpm --filter mobile typecheck && pnpm --filter mobile lint` → PASS.
- [ ] **Step 5: Commit** `feat(mobile): add punch, device, pending and upload history screens`

### Task C8: Routes and wiring

**Files:**

- Create: `apps/mobile/app/punch.tsx`, `app/device.tsx`, `app/pending.tsx`, `app/batches/index.tsx`, `app/batches/[id].tsx`
- Modify: `app/_layout.tsx` (open the database at boot, start the sync store, foreground → flush), `apps/mobile/README.md`
  (kiosk mode: iOS Guided Access, Android screen pinning; SQLite data; store build needed)

- [ ] **Step 1:** Thin routes, e.g. `export { PunchScreen as default } from '@/features/punch/view/punch-screen';`;
      `app/batches/[id].tsx` reads `useLocalSearchParams<{ id: string }>()` and renders `<BatchScreen id={id} />`.
- [ ] **Step 2:** `_layout.tsx` boot: `void getDatabase().then(() => useSyncStore.getState().refresh())` next to
      `useDeviceStore.getState().restore()`. The AppState listener already emits `appForeground`, which the sync store
      subscribes to (C6). `/punch` replaces `/employees` as the paired home.
- [ ] **Step 3: Manual end-to-end** (dev build per `apps/mobile/README.md`, `EXPO_PUBLIC_API_MODE=http` against the
      local API from Track A): register a device in the admin → pair → punch three codes in airplane mode → Pending
      shows 3 waiting → turn the network on → "All synced" within 10 s → the admin's device page shows one sync with
      3 accepted items. Revoke in the admin → the phone returns to Pair with entries kept. Record the result in the PR.
- [ ] **Step 4:** `pnpm turbo run typecheck lint test build` green.
- [ ] **Step 5: Commit** `feat(mobile): route the paired phone to the punch screen`

### Task C9: Track C PR and release

- [ ] Push, open "feat(mobile): offline punches with SQLite queue and batch sync" with the decisions section, the
      manual end-to-end result and this note: _changes `apps/mobile/package.json` (expo-sqlite, expo-crypto) → the OTA
      gate skips it; ship with a manual store build (`mobile-store.yml`), then OTA resumes for later JS-only changes._
- [ ] Merge after Track A. Run the store build workflow (manual trigger, Pedro's rule) and check that TestFlight
      receives it.

---

## Self-review (done while writing)

- **Spec coverage:** data model §4 → 0.1; contract §5 → 0.2; consumers → 0.3; support points §6.1 → A1/B2; employees
  §6.2 → A2/B3; devices §6.3 + pairing §7.2 → A3/B4/C4; sync §5.4 → A4; admin sync views §6.3 → A5/B5; overview §6.4 →
  B6; storage split §7.1 + SQLite schema §7.4 → C1; repository §7.5 → C2; punch §7.3 → C5/C7; sync engine §7.6 →
  C6; re-pairing §7.7 → A4 (recordedDeviceId) + C4; phone screens §7.8 → C7/C8; release §7.9 → C1/C9; clock §8 →
  A4 flags + C6 `noteServerTime` + C7 `skewWarning`; conflicts §9 → A2/A4/C2 tests; testing §10 → each task.
- **Known follow-ups, not in this plan:** removing `POST /devices` (stage-1 phone assignment) once no installed app
  uses it; a background task if D10 is revisited.
