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
