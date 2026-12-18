import { Injectable } from '@nestjs/common';
import type { Device } from '@repo/api-contract';
import { iso, isoOrNull } from '../common/dates';
import { DatabaseService } from '../database/database.service';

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

export interface DeviceRecord {
  device: Device;
  companyId: string;
  tokenVersion: number;
  revoked: boolean;
  pairedAt: Date | null;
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
  pairedAt: r.paired_at,
});

@Injectable()
export class DevicesRepository {
  constructor(private readonly db: DatabaseService) {}

  async findById(id: string): Promise<DeviceRecord | null> {
    const row = await this.db.one<DeviceRow>(`SELECT ${COLUMNS} FROM devices d WHERE d.id = $1`, [id]);
    return row ? toRecord(row) : null;
  }

  async findInCompany(id: string, companyId: string): Promise<DeviceRecord | null> {
    const row = await this.db.one<DeviceRow>(`SELECT ${COLUMNS} FROM devices d WHERE d.id = $1 AND d.company_id = $2`, [
      id,
      companyId,
    ]);
    return row ? toRecord(row) : null;
  }

  async create(input: {
    companyId: string;
    supportPointId: string;
    name: string;
    assignedBy: string;
  }): Promise<DeviceRecord> {
    const row = await this.db.one<{ id: string }>(
      `INSERT INTO devices (company_id, support_point_id, name, assigned_by, paired_at)
       VALUES ($1, $2, $3, $4, now()) RETURNING id`,
      [input.companyId, input.supportPointId, input.name, input.assignedBy],
    );
    return (await this.findById(row!.id))!;
  }

  /** Moves the device (possibly to the same point) and bumps token_version so older tokens stop working. */
  async reassign(input: {
    id: string;
    supportPointId: string;
    name: string;
    assignedBy: string;
  }): Promise<DeviceRecord> {
    await this.db.query(
      `UPDATE devices
         SET support_point_id = $2, name = $3, assigned_by = $4, assigned_at = now(), paired_at = now(),
             token_version = token_version + 1, revoked_at = NULL, revoked_by = NULL, updated_at = now()
       WHERE id = $1`,
      [input.id, input.supportPointId, input.name, input.assignedBy],
    );
    return (await this.findById(input.id))!;
  }

  /** Revokes the device: its token stops working at once (the guard checks revoked_at and token_version). */
  async revoke(id: string, companyId: string, adminId: string): Promise<DeviceRecord | null> {
    const row = await this.db.one<{ id: string }>(
      `UPDATE devices
         SET revoked_at = COALESCE(revoked_at, now()), revoked_by = COALESCE(revoked_by, $3),
             token_version = CASE WHEN revoked_at IS NULL THEN token_version + 1 ELSE token_version END,
             updated_at = now()
       WHERE id = $1 AND company_id = $2 RETURNING id`,
      [id, companyId, adminId],
    );
    return row ? this.findById(row.id) : null;
  }

  async touchLastSeen(id: string): Promise<void> {
    await this.db.query(`UPDATE devices SET last_seen_at = now() WHERE id = $1`, [id]);
  }

  /** Every device of the company, revoked ones last (the admin sees their status). */
  async listByCompany(companyId: string): Promise<Device[]> {
    const rows = await this.db.query<DeviceRow>(
      `SELECT ${COLUMNS} FROM devices d WHERE d.company_id = $1 ORDER BY (d.revoked_at IS NOT NULL), d.name`,
      [companyId],
    );
    return rows.map((r) => toRecord(r).device);
  }
}
