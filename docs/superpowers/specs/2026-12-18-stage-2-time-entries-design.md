# Stage 2 — Time entries: design

- **Status:** approved. On 2026-12-18 Pedro decided to follow the recommendation of every decision in §12 ("pode
  seguir recomendado do início ao fim"). The alternatives stay listed for review; §13 says what changes if one is
  revisited.
- **Date:** 2026-12-18
- **Plan:** [`docs/superpowers/plans/2026-12-18-stage-2-time-entries.md`](../plans/2026-12-18-stage-2-time-entries.md)
- **Base:** stage 1 (`docs/decisions/2026-12-18-stage-1-foundation.md`, `…-first-admin-setup.md`, `…-admin-layout.md`,
  `…-mobile-cd.md`) and the deploy-kit 1.10.0 skills: `react-native-mobile-app` (MVVM, offline-first queue),
  `spa-app-shell` (panel pages), `nextjs-server-action-form` (admin forms), `nestjs-api-baseline` (errors, rate limits).
- **Decided by Pedro on 2026-12-18 (not open):** the phone keeps the time-entry queue and the sync batches in
  **expo-sqlite**. MMKV stays for app state, configuration and the downloaded employee list; SecureStore keeps the
  device token.

## 1. Goal

Make the app do what it is for: an employee types their numeric code on the phone at the support point and a time
entry is recorded, **with or without network**. The entries reach the API in batches. The admin panel shows who the
employees are, which phones are registered, every sync each phone made and what came in each sync. The phone
shows its own upload history and the entries it has not uploaded yet.

Pedro's request, item by item:

| Request                                                                        | Where in this design                   |
| ------------------------------------------------------------------------------ | -------------------------------------- |
| Register the devices that will record time entries                             | §6.3 (admin), §7.2 (phone pairing), D6 |
| Register employees in the admin                                                | §6.2                                   |
| Employee has a numeric code 0–9999, unique                                     | §4.2, D1, D2, D5                       |
| The app records a time entry with the code                                     | §7.3                                   |
| Admin: employees, registered devices, syncs per device, what came in each sync | §6                                     |
| App: upload batches, and the entries not synced yet when offline               | §7.5, §7.6                             |
| Support points CRUD (production is empty)                                      | §6.1                                   |

## 1.1 Offline-first sync at a glance

The short version of §3, §7 and §8–§9, for explaining the design.

- **Local persistence.** Every punch is written to **expo-sqlite** (`ott.db`) _before_ the screen confirms it.
  `time_entries` is the queue (`status`: `pending → in_batch → synced | rejected`). `sync_batches` is the upload
  history (`sending → done | failed`). Indexes are on `(status, seq)`, `batch_id`, `recorded_at_ms` and
  `(employee_id, recorded_at_ms)`. Schema versions use `PRAGMA user_version`, with ordered migrations, each in a
  transaction (§7.4). MMKV keeps only app state and the employee list; the device token is in SecureStore.
- **Client-generated ids.** The phone makes a UUID v4 (`expo-crypto`) for every entry and for every batch. **The id is
  final, not temporary**: the API stores the entry under the same id (`time_entries.id`), so there is no
  temp-id → server-id mapping. The entry id is the idempotency key of the entry, and the batch id is the
  idempotency key of the upload. A local `seq` (SQLite `AUTOINCREMENT`) gives order and feeds clock checks.
- **Upload.** Batches of up to 200 entries, oldest first. A batch keeps its id and its entries until the server
  answers, so a resend is byte-for-byte the same request.
- **Duplicates and conflicts (§9).** If the same batch id arrives again, the server returns the stored result
  (`replayed: true`) and writes nothing. If an entry id is already stored, the item is `duplicate` and the phone
  marks it synced. If the id exists with different contents, the item is rejected `ID_CONFLICT`. An unknown
  employee or point is rejected for that item only; the rest of the batch is stored. One transaction per batch,
  serialized per batch id with an advisory lock, so concurrent resends can't double-write. Entries are
  append-only: there is no edit and therefore no last-write-wins problem in this stage. Business duplicates (the
  same person twice in 60 s) are stopped on the phone.
- **Retry and backoff (§7.6).** A network error, 5xx or 429 retries the **same** batch after
  `min(15 min, 5 s × 2^(n−1)) ± 20 %` jitter. A 400/413 fails the batch and surfaces its entries for a manual
  Retry/Discard, since retrying can't fix a bad request. A 401 `DEVICE_REVOKED` stops syncing and keeps the
  data. Flushes are single-flight.
- **Clock (§8).** The entry keeps the phone's wall clock and UTC offset. The server measures the skew per batch
  (`received_at − sentAt`) and flags `clock_skew`, `future`, `clock_rewind` (time going back while `seq` goes up)
  and `before_registration`. It never rewrites or refuses a time. The admin shows times in the support point's
  time zone.
- **Triggers (D10).** 10 s after a punch (the undo window), app foreground, every 5 min while open, after pairing,
  and "Sync now". The phone sits open at the support point, so the foreground triggers carry the load.
- **Background sync per OS, and why it is not in stage 2.** `expo-background-task` wraps **iOS BGTaskScheduler**
  (`BGAppRefreshTask`) and **Android WorkManager**. On iOS the system decides _if and when_ the task runs. It
  learns from how often the app is used, gives about 30 s of runtime, never runs after the user force-quits the
  app, and Low Power Mode can postpone it, so it cannot be a guarantee. On Android WorkManager is more reliable:
  periodic work runs at most every 15 min, can require "network connected", survives reboots and respects Doze,
  but OEM battery savers can still delay or kill it. Background sync would only _shorten_ the time entries sit on
  the phone. Correctness never depends on it, because entries are durable in SQLite and idempotent on upload. So
  it is deferred (D10 b): it needs a native module and a store build, and it can come later without changing the
  protocol. The same applies to a **connectivity trigger** (`expo-network` /
  `@react-native-community/netinfo` "back online" → flush). It is a cheap extra trigger for a later build, since
  the backoff timer already retries at most 15 min apart.

## 2. Scope

**In:** support points create/edit/deactivate; employees create/edit/deactivate with a punch code; device
registration by pairing code, rename, move, revoke; the phone's punch keypad that works fully offline; a local
queue in SQLite; batch upload with idempotency; retry with backoff; the phone's batch history and pending-entries
screens; admin pages for devices, the syncs of a device and the items of a sync; clock and tamper flags.

**Out (later stages):** timesheets and reports (hours worked, in/out pairing), CSV/payroll export, editing or adding
entries in the admin (D11), more than one admin role, employee PIN or photo, background sync while the app is
closed (D10), push notifications, Android store builds (still off, see `mobile-cd.md`).

## 3. Architecture overview

```
 Admin panel (Next, server-side calls)        Phone (Expo, offline-first)
   support points / employees CRUD              punch keypad ──► SQLite queue (time_entries)
   devices: register → pairing code                 │                    │
   syncs per device, items per sync                 │      sync engine: batch of ≤ 200, id from the phone
            │ admin JWT                             │                    │ device JWT
            ▼                                       ▼                    ▼
                      API (NestJS, pg, plain SQL)
   /support-points  /employees  /device-registrations  /devices/:id/…  /sync-batches/:id
   /device/pair (public, rate-limited)   /device/employees   /device/sync-batches
                                      │
                            Postgres: support_points, employees(code), devices(pairing),
                                      sync_batches, sync_batch_items, time_entries
```

- **The phone is the source of truth until the API acknowledges an entry.** An entry is written to SQLite before
  the screen confirms it. It leaves the phone's "pending" state only when an API response lists it as accepted or
  duplicate.
- **Idempotency is two-level.** The phone makes up the id of every entry and of every batch (UUID v4). Sending the
  same batch again returns the stored result (`replayed: true`). An entry already stored under another batch comes
  back as `duplicate`. A lost response, a retry or a crash between send and acknowledge never creates a second entry.
- **The API records, it does not judge time.** Entries are never refused because of their clock. Odd clocks are
  flagged (§8) and shown in the admin.
- **Contract first.** Every shape in §5 goes into `@repo/api-contract` before anyone uses it (Track 0 of the plan).

## 4. Data model (Postgres)

One migration, `stage_2_time_entries`, created with `pnpm --filter api db:migrate:new --name stage_2_time_entries`.
It is additive. The full SQL is in the plan (Task 0.1). Summary:

### 4.1 `support_points` (changed)

- `+ time_zone text NOT NULL DEFAULT 'America/Sao_Paulo'`: the IANA zone the admin uses to show the point's entries
  in local time (D15). Validated by the API with `Intl.DateTimeFormat`.
- Deactivation instead of deletion (D14): `active = false` hides the point from pairing and from the phone's
  pickers. Employees, devices and entries keep pointing at it (FKs stay `RESTRICT`).

### 4.2 `employees` (changed)

- `+ code integer NOT NULL`, `CHECK (code BETWEEN 0 AND 9999)`.
- `UNIQUE (company_id, code) WHERE active`, a partial unique index (D1: per company; D2: a deactivated employee
  frees their code). The index is also what stops a race between two admins: the second insert fails with
  `23505` and the API turns it into `409 EMPLOYEE_CODE_TAKEN`.
- Existing rows (dev databases only; production has no employees) are backfilled inside the migration with
  sequential codes per company (`row_number() - 1`), then the column becomes `NOT NULL`.
- The code is an **integer**: `0042` and `42` are the same code. The keypad accepts up to 4 digits and shows
  them as typed.
- `support_point_id` stays and means the **home** point (filters, admin grouping). With D3 (punch at any point)
  it does not limit where the employee can punch.
- `registration` (badge number) stays required, as in stage 1.

### 4.3 `devices` (changed)

| column                              | purpose                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| `+ pairing_code_hash text`          | SHA-256 of the normalized pairing code; `NULL` once used or never issued. Unique where not null. |
| `+ pairing_expires_at timestamptz`  | 15 minutes after the code was issued.                                                            |
| `+ paired_at timestamptz`           | When a phone claimed the device. Backfilled with `assigned_at` for stage-1 rows.                 |
| `+ revoked_by uuid` → `admin_users` | Who revoked it.                                                                                  |
| `+ last_sync_at timestamptz`        | Last accepted sync batch.                                                                        |
| `+ app_version text`                | `X-App-Version` from the last device call.                                                       |

The status is derived, not stored: `revoked` if `revoked_at IS NOT NULL`, else `pending` if `paired_at IS NULL`,
else `active`. Revoking sets `revoked_at`, clears any pairing code and bumps `token_version` (stage 1 mechanism).
Claiming a pairing code also bumps `token_version`, so the phone that held the device before stops working as soon as
the new one pairs. Issuing a new code alone does not cut the current phone off.

### 4.4 `sync_batches` (new)

One row per upload accepted by the API.

| column                                                               | notes                                                                                                      |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `id uuid PK`                                                         | made by the phone; the idempotency key of the upload                                                       |
| `company_id`, `device_id`, `support_point_id`                        | the device and its point **when received**                                                                 |
| `device_sent_at timestamptz`                                         | phone clock when it sent the batch                                                                         |
| `received_at timestamptz DEFAULT now()`                              | server clock                                                                                               |
| `clock_skew_ms bigint`                                               | `received_at − device_sent_at` (positive: phone behind). Includes network time, so small values are noise. |
| `entry_count`, `accepted_count`, `duplicate_count`, `rejected_count` | integers                                                                                                   |
| `queue_size integer`                                                 | entries still waiting on the phone after this batch (admin sees a backlog)                                 |
| `app_version text`                                                   | from `X-App-Version`                                                                                       |

Index `(device_id, received_at DESC)` for the device page.

### 4.5 `sync_batch_items` (new)

Exactly what came in each batch, including duplicates and rejections, so the admin's "what came from this device in
this sync" view is complete and auditable.

`(batch_id, entry_id) PK`, `position int`, `status text CHECK IN ('accepted','duplicate','rejected')`,
`reason text` (item error code when rejected), `payload jsonb` (the item as sent). Index on `entry_id`.

### 4.6 `time_entries` (new)

| column                                          | notes                                                                                                                                                                                  |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id uuid PK`                                    | made by the phone                                                                                                                                                                      |
| `company_id`, `employee_id`, `support_point_id` | FKs; the point is the one where the phone was at punch time                                                                                                                            |
| `employee_code integer`                         | snapshot of the code typed                                                                                                                                                             |
| `device_id uuid` → `devices`                    | the device that **uploaded** it (from the token, never from the body)                                                                                                                  |
| `recorded_device_id uuid`                       | the device id the phone had **when punching** (from the body, no FK). Differs from `device_id` only when a phone was re-paired as another device while holding pending entries (§7.7). |
| `batch_id uuid` → `sync_batches`                | the batch that first delivered it                                                                                                                                                      |
| `recorded_at timestamptz`                       | phone clock at punch time (D12)                                                                                                                                                        |
| `tz_offset_minutes smallint`                    | phone UTC offset at punch time                                                                                                                                                         |
| `device_sequence bigint`                        | the phone's local monotonic counter (§8)                                                                                                                                               |
| `received_at timestamptz DEFAULT now()`         |                                                                                                                                                                                        |
| `flags text[] DEFAULT '{}'`                     | subset of `clock_skew`, `future`, `clock_rewind`, `before_registration`, `code_changed` (§8)                                                                                           |

Indexes: `(company_id, recorded_at DESC)`, `(employee_id, recorded_at DESC)`, `(batch_id)`,
`(device_id, recorded_at DESC)`. Entries are never updated or deleted in this stage (D11).

## 5. API

All shapes live in `@repo/api-contract` (plan Task 0.2 has the zod code). Errors stay `{ code, error }`.

### 5.1 New error codes

| code                       | HTTP | when                                                              |
| -------------------------- | ---- | ----------------------------------------------------------------- |
| `SUPPORT_POINT_NAME_TAKEN` | 409  | `UNIQUE (company_id, name)` violated                              |
| `EMPLOYEE_CODE_TAKEN`      | 409  | another active employee of the company has the code               |
| `PAIRING_CODE_INVALID`     | 400  | unknown, used or expired pairing code (one message for all three) |
| `BATCH_ID_CONFLICT`        | 409  | the batch id exists for another company (should never happen)     |

Item-level `reason` values in a sync response (not HTTP errors): `EMPLOYEE_NOT_FOUND`, `SUPPORT_POINT_NOT_FOUND`,
`ID_CONFLICT`.

### 5.2 Admin endpoints (admin JWT, always scoped to the admin's company; another company's id answers 404)

| method & path                    | body / query                                                                       | response                                                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `GET /support-points`            | —                                                                                  | `supportPointListResponse` (now with `timeZone`)                                                          |
| `GET /support-points/:id`        | —                                                                                  | `supportPoint`                                                                                            |
| `POST /support-points`           | `createSupportPointBody`                                                           | `supportPoint` (201)                                                                                      |
| `PATCH /support-points/:id`      | `updateSupportPointBody` (incl. `active`)                                          | `supportPoint`                                                                                            |
| `GET /employees`                 | `employeeListQuery` (`supportPointId?`, `active?`, `q?` on name/code/registration) | `employeeListResponse`                                                                                    |
| `GET /employees/:id`             | —                                                                                  | `employee`                                                                                                |
| `GET /employees/next-code`       | —                                                                                  | `{ code: number \| null }`: the lowest free code (D5), `null` when all 10 000 are taken                   |
| `POST /employees`                | `createEmployeeBody`                                                               | `employee` (201)                                                                                          |
| `PATCH /employees/:id`           | `updateEmployeeBody` (incl. `active`)                                              | `employee`                                                                                                |
| `GET /devices`                   | —                                                                                  | `deviceListResponse`: all devices, revoked included, with status, last sync, last queue size              |
| `GET /devices/:id`               | —                                                                                  | `deviceDetailResponse`                                                                                    |
| `POST /device-registrations`     | `{ name, supportPointId }`                                                         | `deviceRegistrationResponse` `{ device, pairingCode, pairingExpiresAt }` (201)                            |
| `POST /devices/:id/pairing-code` | —                                                                                  | `deviceRegistrationResponse` (new code; also used to re-pair a revoked device)                            |
| `PATCH /devices/:id`             | `{ name?, supportPointId? }`                                                       | `device`. Moving a device does not need re-pairing; the phone picks up the new point on its next refresh. |
| `POST /devices/:id/revoke`       | —                                                                                  | `device`                                                                                                  |
| `GET /devices/:id/sync-batches`  | `?before=<iso>&limit=1..100` (default 50)                                          | `{ batches, nextBefore }`, newest first, keyset on `received_at`                                          |
| `GET /sync-batches/:id`          | —                                                                                  | `syncBatchDetailResponse`: batch, device, point, items with employee name and flags                       |

`POST /devices` (stage 1: the phone assigns itself with an admin token) stays as is until the mobile pairing
release is installed everywhere. A later PR removes it (expand/contract).

### 5.3 Device endpoints

| method & path               | auth                                                           | body            | response                                                                                                                             |
| --------------------------- | -------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /device/pair`         | public, rate-limited (10/min per IP, 5 failures/15 min per IP) | `{ code }`      | `pairDeviceResponse` = stage 1 `assignDeviceResponse` (`device`, `supportPoint`, `deviceToken`)                                      |
| `GET /device/employees`     | device JWT                                                     | —               | unchanged shape; with D3 it returns **every active employee of the company** (with `code`), plus the device's current `supportPoint` |
| `POST /device/sync-batches` | device JWT                                                     | `syncBatchBody` | `syncBatchResponse`                                                                                                                  |

Every device call updates `devices.last_seen_at` and `app_version`.

### 5.4 `POST /device/sync-batches` semantics

Body: `{ id, sentAt, queueSize, entries: [≤ 200 × { id, employeeId, employeeCode, supportPointId, recordedDeviceId,
recordedAt, tzOffsetMinutes, sequence }] }`. Entry ids must be unique within the batch (zod refine → 400).

In one transaction, under `pg_advisory_xact_lock(hashtext(batch id))`:

1. If `sync_batches.id` exists: same company → return the stored result rebuilt from `sync_batch_items` with
   `replayed: true` (also when the device differs: §7.7). Other company → `409 BATCH_ID_CONFLICT`.
2. Load the company's employees and points referenced by the batch (two `= ANY($1)` queries).
3. For each entry, in order:
   - employee not in the company → `rejected / EMPLOYEE_NOT_FOUND`; point not in the company →
     `rejected / SUPPORT_POINT_NOT_FOUND` (deactivated employees and points are accepted: the phone was offline);
   - `INSERT … ON CONFLICT (id) DO NOTHING RETURNING id`. Inserted → `accepted`. Not inserted → read the existing
     row: same company, employee and `recorded_at` → `duplicate`; else `rejected / ID_CONFLICT`;
   - flags computed before the insert (§8).
4. Insert the `sync_batches` row and every `sync_batch_items` row; set `devices.last_sync_at = now()`.
5. Respond `{ batchId, receivedAt, clockSkewMs, replayed: false, results: [{ id, status, reason }], counts }`.

A batch is never partially stored: either everything above commits or the client gets 5xx and resends the same
batch. Nest's default 100 kB JSON limit is enough: 200 entries are about 70 kB, and a test sends a full batch.

## 6. Admin panel

Every page follows `spa-app-shell`: `<PageBar>` with title, description, breadcrumb and actions; `metadata` from the
same header; no `<h1>` in content; loading, error and empty states as in the admin layout decisions. Forms use
`nextjs-server-action-form` (Server Action + `useActionState`, zod from the contract on the server, field errors
from the API's `409`s). Times are shown in the support point's time zone, with the zone abbreviation. Missing
shadcn components (`dialog`, `alert-dialog`, `select`, `textarea`) are ported into `@repo/ui` first.

Nav: Overview · Support points · Employees · Devices.

### 6.1 Support points

- `/support-points`: table (name, address, time zone, employees, devices, status) with a "New support point" action.
- `/support-points/new` and `/support-points/[id]/edit`: name, address, time zone (select of common Brazilian zones +
  free IANA text), active.
- `/support-points/[id]` (exists): adds an Edit action and the point's devices next to its employees.

### 6.2 Employees

- `/employees`: table (code, name, registration, role, home point, status) with filters (point, active/inactive/all,
  search). Action "New employee".
- `/employees/new`: name, code (pre-filled from `GET /employees/next-code`, editable), registration, role, home point.
  `409 EMPLOYEE_CODE_TAKEN` shows under the code field.
- `/employees/[id]/edit`: same fields plus active. Reactivating an employee whose code was reused fails with the same
  field error.
- No delete: entries reference employees.

### 6.3 Devices

- `/devices`: table (name, point, status badge pending/active/revoked, last seen, last sync, waiting on phone =
  last `queue_size`, app version). Action "Register device".
- `/devices/new`: name + point → the page shows the pairing code in large type (`K7Q4-M2XP`), its expiry countdown
  and "type this code in the app". The code is shown once; leaving the page loses it ("New code" makes another).
- `/devices/[id]`: device facts, actions Edit (name, point), New pairing code, Revoke (confirmation dialog explaining
  that entries still on the phone upload only after it is paired again). Below: the device's syncs table
  (received at, phone sent at, clock offset, entries, accepted/duplicate/rejected, waiting on phone, app version),
  paginated with "Older".
- `/devices/[id]/syncs/[batchId]`: batch facts and an items table (position, code, employee, point, recorded at in
  the point's zone, status, reason, flags as badges with tooltips). Entries whose `recorded_device_id` differs from
  the device show "recorded under a previous registration".

### 6.4 Overview

Adds counters: active employees, active devices, devices with a backlog (`queue_size > 0` on the last batch), and
the most recent sync across all devices.

## 7. Mobile app

### 7.1 Storage split

| Data                                                 | Where                                                   |
| ---------------------------------------------------- | ------------------------------------------------------- |
| Device token                                         | SecureStore (`vault`, unchanged)                        |
| Assignment (device id, point, name), UI state, theme | MMKV via zustand `persist` (unchanged)                  |
| Downloaded employees (now with `code`)               | MMKV via zustand `persist` (unchanged store, new field) |
| **Time entries queue, sync batches, local sequence** | **expo-sqlite, database `ott.db`** (Pedro's decision)   |

SQLite data is **never** cleared by a device reset or a revocation. Synced rows are pruned after 30 days.
Pending and rejected rows are kept until synced or discarded by hand.

### 7.2 Device pairing (D6)

The admin-login screen is replaced by "Pair this phone": an 8-character code field (Crockford alphabet, the dash
optional, case-insensitive). `POST /device/pair` → token into the vault, assignment into MMKV, employees
downloaded. The `admin-session` feature and the support point picker are removed from the app. `DEVICE_REVOKED`
on any call → back to the pairing screen. Pending entries stay, and the screen shows "N entries waiting. They upload
after this phone is paired again".

### 7.3 Punch flow

Home screen when paired: support point name, a large clock, a 4-digit display, a 0–9 keypad with ⌫ and ✓, and a
status chip ("All synced" / "12 waiting · offline") that opens the device menu.

1. The employee types 1–4 digits and taps ✓.
2. Lookup in the MMKV employee list (D3: the whole company's active employees), by `code`.
3. **Unknown code** (D8): the screen shows "Code 123 not found" and keeps nothing. If online, an employee refresh
   starts and the screen says "Updating list… try again in a moment".
4. **Repeat within 60 s** for the same employee (D9): no new entry; "Already recorded at 08:01".
5. Otherwise the entry is written to SQLite (`status = pending`), and only then the confirmation shows
   (D7): employee name, time, "Recorded" for 4 s, with an **Undo** button. Undo deletes the row; it works only
   while the row is `pending` and not in a batch, which is why the sync engine waits 10 s after the last punch.
6. The keypad clears and is ready for the next person.

The entry is `{ id: randomUUID(), employeeId, employeeCode, employeeName, supportPointId (assignment),
deviceId (assignment), recordedAt: now with local offset, recordedAtMs, tzOffsetMinutes, seq (AUTOINCREMENT) }`.
`randomUUID` comes from `expo-crypto`.

### 7.4 SQLite schema on the phone

Opened once with `openDatabaseAsync('ott.db')`, `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`.
Migrations are an ordered list of SQL strings in `src/services/database/migrations.ts`. The runner reads
`PRAGMA user_version` and applies the missing ones, each in a transaction that also sets `user_version`. A migration
already shipped is never edited (same rule as the API). Version 1:

```sql
CREATE TABLE sync_batches (
  id                 TEXT PRIMARY KEY,            -- UUID, idempotency key sent to the API
  status             TEXT NOT NULL DEFAULT 'sending'
                     CHECK (status IN ('sending', 'done', 'failed')),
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
CREATE INDEX sync_batches_status_idx  ON sync_batches (status, created_at_ms);
CREATE INDEX sync_batches_created_idx ON sync_batches (created_at_ms DESC);

CREATE TABLE time_entries (
  seq                INTEGER PRIMARY KEY AUTOINCREMENT,  -- local monotonic sequence, sent as `sequence`
  id                 TEXT NOT NULL UNIQUE,               -- UUID, idempotency key sent to the API
  employee_id        TEXT NOT NULL,
  employee_code      INTEGER NOT NULL,
  employee_name      TEXT NOT NULL,                      -- snapshot for offline screens
  support_point_id   TEXT NOT NULL,
  device_id          TEXT NOT NULL,                      -- sent as recordedDeviceId
  recorded_at        TEXT NOT NULL,                      -- ISO 8601 with offset
  recorded_at_ms     INTEGER NOT NULL,                   -- epoch ms: ranges and sort
  tz_offset_minutes  INTEGER NOT NULL,
  status             TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'in_batch', 'synced', 'rejected')),
  batch_id           TEXT REFERENCES sync_batches (id),
  result             TEXT CHECK (result IN ('accepted', 'duplicate', 'rejected')),
  reject_reason      TEXT,
  synced_at_ms       INTEGER
);
CREATE INDEX time_entries_status_seq_idx       ON time_entries (status, seq);
CREATE INDEX time_entries_batch_idx            ON time_entries (batch_id);
CREATE INDEX time_entries_recorded_idx         ON time_entries (recorded_at_ms);
CREATE INDEX time_entries_employee_recorded_idx ON time_entries (employee_id, recorded_at_ms);
```

State machine: entry `pending → in_batch → synced | rejected`. A `failed` batch (whole batch refused with 400) puts
its entries in `rejected` with `reject_reason = 'BATCH_REJECTED'`. "Retry" moves rejected entries back to
`pending` (a new batch id), and "Discard" deletes them after a confirmation. Batch `sending → done | failed`.

### 7.5 Repository and layers

- `src/services/database/sql-database.ts`: a `SqlDatabase` port (`exec`, `run`, `all`, `first`, `transaction`).
  `expo-sqlite-database.ts` implements it over `expo-sqlite`. Tests implement it over Node's built-in
  `node:sqlite` (`test/node-sqlite-database.ts`), so the repository's real SQL runs in the Jest `logic` project
  with no native module.
- `src/features/time-entries/model/time-entries-repository.ts`: every SQL statement for entries and batches
  (insert, undo, last punch of an employee, pending list and count, build batch, open batch, record attempt,
  apply result, fail batch, retry/discard rejected, history, batch detail, prune). It is plain TS over the port
  and does not import expo or react-native.
- `src/features/punch/…`: keypad model (digit rules, lookup, repeat window), `createPunchStore` viewmodel, punch
  screen view.
- `src/features/sync/…`: backoff model, `createSyncStore` (sync engine plus counts and lists for screens),
  screens for status, pending entries, batch history and batch detail.
- Zustand holds what screens render (counts, current lists, syncing flag, last error, next attempt). SQLite is the
  persistence. The store reloads from the repository after each change.

### 7.6 Sync engine (D10)

`flush()` is single-flight: a call during a run schedules one more pass instead of running in parallel.

1. No device token → stop.
2. Take the open batch (`status = 'sending'`, oldest). If there is none and some entry is `pending` and older than
   10 s (the undo window), build one: in one transaction insert the batch with a new UUID and mark up to
   200 pending entries (by `seq`) `in_batch` with that `batch_id`.
3. `POST /device/sync-batches` with the batch id, `sentAt = now`, `queueSize` = pending + in-batch entries outside
   this batch, and the batch's entries in `seq` order. A resend always carries the same id and the same entries.
4. **2xx** → one transaction: each result to its entry (`synced` with `result` accepted/duplicate, or `rejected`
   with the reason), batch `done` with counts, skew and server time. Loop to step 2.
5. **Network error, 5xx, 429** → `attempts + 1`, `last_error`, `next_attempt_at_ms = now + backoff`; a timer
   calls `flush()` then. Backoff: `min(15 min, 5 s × 2^(attempts−1))` ± 20 % jitter.
6. **401 `DEVICE_REVOKED`** → emit `deviceRevoked` (the app goes to pairing). The batch stays `sending`.
7. **400 / 413** → batch `failed`, its entries `rejected / BATCH_REJECTED`, surfaced on the pending screen. No
   automatic retry: a contract bug needs an app update; then "Retry".

Triggers: 10 s after a punch, app foreground, a 5-minute interval while the app is open, a successful pairing,
"Sync now" (which resets the backoff wait). No background task while the app is closed. After every
successful sync and every 30 minutes the employee list refreshes too, so new employees and codes reach the phone.

### 7.7 Re-pairing with entries still on the phone (D13)

The upload is attributed to the device of the **token**, and `recordedDeviceId` carries the device the entry was
punched on. So when a phone is revoked and paired again (same device row via "New pairing code", or a new row), its
pending entries upload normally. The admin sees them in the new device's sync, marked "recorded under a previous
registration" when the ids differ. A revoked token can never upload.

### 7.8 Phone screens

- **Punch** (home): §7.3.
- **Device** (from the status chip): point, device name, app version, last sync, waiting count, clock warning when the
  last measured skew is above 5 min ("This phone's clock is 12 min behind the server"), "Sync now", links below.
- **Pending entries**: entries in `pending`, `in_batch` and `rejected`, newest first. Each row shows employee, code,
  recorded time and state (Waiting / Uploading / Needs attention + reason). Retry and Discard act on rejected rows.
  This screen works fully offline from SQLite.
- **Upload history**: batches newest first, kept 30 days (created, status, entries, accepted/duplicate/rejected,
  attempts, last error).
- **Batch detail**: the batch's entries and per-entry result.
- **Employees** (exists): adds the code column and "Refresh".

Routes stay thin in `app/`: `/pair`, `/punch`, `/device`, `/pending`, `/batches`, `/batches/[id]`, `/employees`.

### 7.9 Release impact

`expo-sqlite` and `expo-crypto` are native modules. Adding them changes `apps/mobile/package.json` and the runtime
fingerprint, so the OTA gate skips that merge, as it should (`mobile-cd.md`). **The mobile track ships only through a
manual store build** (iOS TestFlight). Both modules come in the same PR so that one binary carries them.

## 8. Clock, time zones and tampering

- **Storage:** every instant is `timestamptz` (UTC) on the API and ISO 8601 with offset on the phone. The phone also
  sends its UTC offset at punch time.
- **Display:** the admin shows instants in the **support point's** time zone (`support_points.time_zone`), not the
  admin's browser zone and not the phone's offset. The phone shows its own local time.
- **Clock trust (D12):** `recorded_at` is the phone's clock, stored as reported. The API adds flags and never
  changes or refuses an entry for its time:
  - `clock_skew`: the batch's `|clock_skew_ms|` is above 5 minutes;
  - `future`: `recorded_at` later than `received_at + 5 min`;
  - `clock_rewind`: within the device's sequence order, `recorded_at` goes back more than 1 minute compared with the
    previous entry (in the batch, or the device's last stored entry);
  - `before_registration`: `recorded_at` earlier than the device's `paired_at − 5 min`;
  - `code_changed`: the employee's current code differs from the code typed (the admin changed it while the phone
    was offline). Information only.
- **Phone-side cue:** the phone keeps the skew from the last API response (`receivedAt`, `generatedAt`) and shows a
  warning on the device screen when it is above 5 minutes.
- **Known limits (accepted for this stage):** someone who changes the phone clock and sets it back before the next
  sync is caught only by `clock_rewind`. Anyone who knows a code can punch for that person (buddy punching; a PIN
  or photo is a later stage). Uninstalling the app loses pending entries, and the device screen says so. The phone's
  SQLite file is not encrypted; it holds names, codes and times, no secrets. Operationally, phones should run in
  kiosk mode (iOS Guided Access / Android screen pinning), which is documented in the mobile README.

## 9. Conflicts and duplicates

| Case                                        | Outcome                                                                     |
| ------------------------------------------- | --------------------------------------------------------------------------- |
| Response lost, same batch resent            | `replayed: true`, stored results; nothing new written                       |
| Entry already stored under an earlier batch | `duplicate`; entry marked synced on the phone                               |
| Same entry id twice in one batch            | 400 (zod refine); the phone never builds that (UNIQUE id)                   |
| Two admins give the same code at once       | partial unique index; the second gets 409 `EMPLOYEE_CODE_TAKEN`             |
| Employee deactivated while phone offline    | entry accepted (the phone's list was valid when punched)                    |
| Code changed while phone offline            | entry accepted with the employee id the phone resolved, flag `code_changed` |
| Device moved to another point while offline | entry keeps the point it was punched at                                     |
| Device revoked with pending entries         | kept on the phone; upload after re-pairing (§7.7)                           |
| Same person punches twice in a minute       | the phone ignores the second (D9); across phones both are kept              |
| Batch id from another company               | 409 `BATCH_ID_CONFLICT` (only a bug or an attack produces it)               |

## 10. Testing

- **Contract** (`packages/api-contract`, vitest): code range edges (−1, 0, 9999, 10000, 1.5), the pairing code
  normalizer, duplicate entry ids refused, the time zone refine, the 200-entry cap.
- **API integration** (vitest + supertest + real Postgres; one test database per worktree, see
  `docs/lessons/2026-12-18-shared-test-database-between-worktrees.md`): the migration on a database with stage-1
  rows (backfill, NOT NULL, partial unique); support point CRUD and the name 409; employee CRUD, `next-code`, the 409,
  concurrent creates with the same code (one 201, one 409), reactivation conflict; registration → pair → token works,
  expired, reused and wrong codes, the rate limit; revoke → `DEVICE_REVOKED`; new code re-pairs the same row;
  sync: accept, replay, duplicate across batches, foreign employee/point rejected, `ID_CONFLICT`, each flag, an
  oversize batch 400, company isolation on every admin read; employees for a device include the whole company with
  codes.
- **Admin** (vitest): the PageBar audit covers the new pages automatically; unit tests for time formatting in a
  point's zone and the code field prefill; Server Action tests mapping API 409s to field errors.
- **Mobile logic** (Jest `logic`, Node): the migration runner (fresh, upgrade, idempotent) and every repository method
  against `node:sqlite`; the keypad model; the punch store (unknown code, repeat window, undo window); the sync store
  with the mock transport: offline punch then online upload writes one entry on the mock server; a lost response then
  replay; revoked stops and keeps entries; 400 fails the batch; backoff schedule; single-flight flush; device reset
  does not touch SQLite; pruning keeps pending rows.
- **Mobile UI** (Jest `ui`, RNTL 14): keypad typing and confirmation with Undo; pending screen with a rejected row;
  pairing screen error.
- **Manual end-to-end** before merging the mobile track: register a device in the admin, pair a dev build, punch in
  airplane mode, check the pending screen, go online, check the admin's sync and items.

## 11. Delivery: tracks

Track 0 runs first and alone. Tracks A, B and C then run in parallel, each in its own worktree, branch and test
database.

| Track            | Branch                     | Contents                                                                                                                                                                               | Merge order                                                        |
| ---------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **0 Foundation** | `feat/stage-2-foundation`  | the migration, the contract, the minimal API and mock changes that keep the repo green (employee `code`, point `timeZone`, device status fields), dev seed with codes, decision record | 1st                                                                |
| **A API**        | `feat/api-time-entries`    | support points and employees CRUD, device registration/pairing/revoke, sync upload, admin sync reads                                                                                   | 2nd                                                                |
| **B Admin**      | `feat/admin-time-entries`  | `@repo/ui` dialog/select ports, support points, employees and devices pages, syncs and items pages, overview                                                                           | after A (the panel deploys on merge and would call missing routes) |
| **C Mobile**     | `feat/mobile-time-entries` | expo-sqlite + expo-crypto, database port and migrations, repository, pairing, punch, sync engine, screens, mock transport                                                              | after A; ships with a store build                                  |

B and C develop against the contract (C against the mock transport), so they don't wait on A to start. Only one
track writes migrations (Track 0), which keeps migrations from conflicting. The plan's "Parallel work and file
ownership" section lists the paths each track owns, so three agents can work at the same time.

## 12. Decisions

**Decided on 2026-12-18: the recommended option of each one (Pedro: "pode seguir recomendado do início ao fim").**
The other options stay listed in case Pedro wants to revisit one; §13 says what that would change.

| #   | Question                                                                  | Options                                                                                                                                                                                                                                                    | Decided (recommendation)                                                                                                                                      |
| --- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Is the code unique per company or across the whole system?                | **a)** per company · b) global                                                                                                                                                                                                                             | **a**: each client company numbers its own people from 0; global would cap the whole product at 10 000 employees.                                             |
| D2  | Can a deactivated employee's code be given to someone else?               | **a)** yes, unique only among active employees · b) never reused                                                                                                                                                                                           | **a**: 10 000 codes run out with turnover; entries keep the employee id, so history stays right.                                                              |
| D3  | Is an employee tied to one support point, or can they punch at any point? | **a)** any point of the company (the phone downloads all active employees; the employee's point is their "home") · b) only at their own point                                                                                                              | **a**: field teams move between bases; the list is small (≤ 10 000 rows).                                                                                     |
| D4  | Entry type                                                                | **a)** plain punch, in/out worked out later in reports · b) the employee picks In or Out · c) the app alternates In/Out per day                                                                                                                            | **a**: one tap, no wrong choice offline; pairing in/out is a report concern.                                                                                  |
| D5  | Who assigns the code?                                                     | **a)** admin types it, the form pre-fills the lowest free code · b) always automatic · c) always typed, no suggestion                                                                                                                                      | **a**: lets the company reuse badge numbers and is still quick.                                                                                               |
| D6  | Device registration flow                                                  | **a)** the admin registers the device in the panel and gets a one-time 8-character pairing code (15 min) that is typed in the app; the admin login leaves the phone · b) keep the stage-1 flow (admin signs in on the phone and picks the point) · c) both | **a**: matches "register the devices in the admin", keeps admin passwords off shared phones, and the device shows up in the panel before the phone is set up. |
| D7  | What does the phone show after a punch?                                   | **a)** the employee's name and time for 4 s, with Undo · b) the name, and the entry saves only after "Confirm" · c) only "Recorded"                                                                                                                        | **a**: catches a mistyped code without slowing the line.                                                                                                      |
| D8  | Unknown code while offline                                                | **a)** refuse on the phone ("Code not found"); if online, refresh the list · b) record it as "unresolved" and let the API match the code at upload                                                                                                         | **a**: no entry for nobody; b) can attach an entry to the wrong person if codes change in between.                                                            |
| D9  | Same employee punches again within a minute                               | **a)** ignore it and show the first time · b) always record · c) ask                                                                                                                                                                                       | **a**: double taps are the common case. Window: 60 s.                                                                                                         |
| D10 | When does the phone sync?                                                 | **a)** 10 s after a punch, on foreground, every 5 min while open, on "Sync now"; backoff up to 15 min; no background task · b) a) + background task (`expo-background-task`) while the app is closed                                                       | **a**: the phone sits open at the point; background tasks are unreliable on iOS and add a native module.                                                      |
| D11 | Can the admin edit or delete entries?                                     | **a)** no, read-only in stage 2 · b) "void" with a reason (soft, audited) · c) edit and add manual entries                                                                                                                                                 | **a**: corrections come with timesheets in a later stage and need an audit trail.                                                                             |
| D12 | Trust in the phone's clock                                                | **a)** store the phone time and flag suspicious entries (§8) · b) also store a "corrected" time using the batch's skew · c) refuse punches while the phone never synced its clock                                                                          | **a**: honest and simple; b) is wrong whenever the clock changed between punch and upload; c) breaks offline.                                                 |
| D13 | Revoked phone with entries not uploaded                                   | **a)** keep them; they upload after the phone is paired again · b) let a revoked token still upload (upload only) · c) discard                                                                                                                             | **a**: no lost punches and a stolen phone can't upload.                                                                                                       |
| D14 | Support point removal                                                     | **a)** deactivate only · b) hard delete when nothing references it                                                                                                                                                                                         | **a**: entries keep their history.                                                                                                                            |
| D15 | Time zone for showing entries                                             | **a)** per support point, default America/Sao_Paulo · b) one zone for the whole company                                                                                                                                                                    | **a**: points may be in different states (e.g. Amazonas is UTC−4).                                                                                            |

## 13. If a decision is revisited

| Decision → option | Change                                                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1 b              | Unique index `(code) WHERE active` instead of `(company_id, code)`; `next-code` scans all companies. Contract unchanged.                                      |
| D2 b              | Full unique `(company_id, code)`; deactivated codes are never reused; `next-code` skips them.                                                                 |
| D3 b              | `GET /device/employees` keeps returning only the point's employees; the API rejects an entry whose employee's home point differs (`EMPLOYEE_NOT_AT_POINT`).   |
| D4 b/c            | Add `kind text CHECK IN ('in','out')` to `time_entries` (Track 0), `kind` to the upload item, In/Out buttons (b) or local alternation (c) in the punch store. |
| D5 b              | Code field read-only; `POST /employees` ignores the code and assigns the next free one inside the insert.                                                     |
| D6 b              | Track A drops registration/pairing (keeps revoke, rename, move); Track C keeps the admin-session feature. `devices` pairing columns are not added.            |
| D6 c              | Both flows; Track C keeps the admin-session feature and adds pairing as a second option.                                                                      |
| D7 b              | The punch store gets a `confirming` state; the row is inserted on Confirm; no Undo.                                                                           |
| D8 b              | Entries carry `employeeId: null` + code; the API resolves by code at upload, else `rejected / EMPLOYEE_NOT_FOUND`; the admin gets an "unresolved" filter.     |
| D10 b             | Track C adds `expo-background-task` (same store build) calling `flush()`.                                                                                     |
| D11 b             | New migration with `voided_at`, `voided_by`, `void_reason`; admin action on the batch items page.                                                             |
| D12 b             | `time_entries.corrected_at = recorded_at + batch skew`, shown next to the phone time.                                                                         |
| D13 b             | `DeviceAuthGuard` lets a revoked token reach only `POST /device/sync-batches` for entries recorded before `revoked_at`.                                       |
