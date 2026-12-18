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
