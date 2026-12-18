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
