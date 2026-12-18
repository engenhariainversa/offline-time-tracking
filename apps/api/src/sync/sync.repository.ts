import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { SyncItemStatus, TimeEntryFlag, TimeEntryUpload } from '@repo/api-contract';
import { DatabaseService } from '../database/database.service';

export interface BatchRow {
  id: string;
  company_id: string;
  device_id: string;
  support_point_id: string;
  device_sent_at: Date;
  received_at: Date;
  /** bigint: pg returns it as a string. */
  clock_skew_ms: string;
  entry_count: number;
  accepted_count: number;
  duplicate_count: number;
  rejected_count: number;
  queue_size: number;
  app_version: string | null;
}

export interface DetailItemRow {
  entry_id: string;
  position: number;
  status: SyncItemStatus;
  reason: string | null;
  payload: TimeEntryUpload;
  employee_id: string | null;
  employee_name: string | null;
  flags: TimeEntryFlag[] | null;
}

@Injectable()
export class SyncRepository {
  constructor(private readonly db: DatabaseService) {}

  async findBatch(tx: PoolClient, id: string): Promise<BatchRow | null> {
    return (await tx.query<BatchRow>('SELECT * FROM sync_batches WHERE id = $1', [id])).rows[0] ?? null;
  }

  async lastEntryOfDevice(tx: PoolClient, deviceId: string) {
    const r = await tx.query<{ recorded_at: Date; device_sequence: string }>(
      `SELECT recorded_at, device_sequence FROM time_entries WHERE device_id = $1
       ORDER BY device_sequence DESC LIMIT 1`,
      [deviceId],
    );
    const row = r.rows[0];
    return row ? { recordedAt: row.recorded_at, sequence: Number(row.device_sequence) } : null;
  }

  async findEntry(tx: PoolClient, id: string) {
    const r = await tx.query<{ company_id: string; employee_id: string; recorded_at: Date }>(
      'SELECT company_id, employee_id, recorded_at FROM time_entries WHERE id = $1',
      [id],
    );
    return r.rows[0] ?? null;
  }

  async pointIdsInCompany(tx: PoolClient, companyId: string, ids: string[]): Promise<Set<string>> {
    const r = await tx.query<{ id: string }>(
      'SELECT id FROM support_points WHERE company_id = $1 AND id = ANY($2::uuid[])',
      [companyId, ids],
    );
    return new Set(r.rows.map((x) => x.id));
  }

  async insertBatch(tx: PoolClient, b: BatchRow): Promise<void> {
    await tx.query(
      `INSERT INTO sync_batches (id, company_id, device_id, support_point_id, device_sent_at, received_at,
         clock_skew_ms, entry_count, accepted_count, duplicate_count, rejected_count, queue_size, app_version)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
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

  /** Inserts the entry unless its id exists; true when inserted. */
  async insertEntry(
    tx: PoolClient,
    e: TimeEntryUpload & { companyId: string; deviceId: string; batchId: string; flags: TimeEntryFlag[] },
  ): Promise<boolean> {
    const r = await tx.query(
      `INSERT INTO time_entries (id, company_id, employee_id, employee_code, support_point_id, device_id,
         recorded_device_id, batch_id, recorded_at, tz_offset_minutes, device_sequence, flags)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) ON CONFLICT (id) DO NOTHING RETURNING id`,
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
  ): Promise<void> {
    for (const it of items) {
      await tx.query(
        `INSERT INTO sync_batch_items (batch_id, entry_id, position, status, reason, payload)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [batchId, it.entry.id, it.position, it.status, it.reason, JSON.stringify(it.entry)],
      );
    }
  }

  async setCounts(tx: PoolClient, batchId: string, accepted: number, duplicate: number, rejected: number) {
    await tx.query(
      'UPDATE sync_batches SET accepted_count = $2, duplicate_count = $3, rejected_count = $4 WHERE id = $1',
      [batchId, accepted, duplicate, rejected],
    );
  }

  async itemsOf(tx: PoolClient, batchId: string) {
    const r = await tx.query<{ entry_id: string; status: SyncItemStatus; reason: string | null }>(
      'SELECT entry_id, status, reason FROM sync_batch_items WHERE batch_id = $1 ORDER BY position',
      [batchId],
    );
    return r.rows;
  }

  async markDeviceSynced(tx: PoolClient, deviceId: string, appVersion: string | null): Promise<void> {
    await tx.query(
      'UPDATE devices SET last_sync_at = now(), last_seen_at = now(), app_version = COALESCE($2, app_version) WHERE id = $1',
      [deviceId, appVersion],
    );
  }

  // ── Admin reads ──

  /** Newest first; returns up to limit + 1 rows so the caller knows whether there is a next page. */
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
    return this.db.query<DetailItemRow>(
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
}
