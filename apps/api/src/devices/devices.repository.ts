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
  last_seen_at: Date | null;
  revoked_at: Date | null;
}

export interface DeviceRecord {
  device: Device;
  companyId: string;
  tokenVersion: number;
  revoked: boolean;
}

const COLUMNS = `id, company_id, support_point_id, name, token_version, assigned_at, last_seen_at, revoked_at`;

const toRecord = (r: DeviceRow): DeviceRecord => ({
  device: {
    id: r.id,
    name: r.name,
    supportPointId: r.support_point_id,
    assignedAt: iso(r.assigned_at),
    lastSeenAt: isoOrNull(r.last_seen_at),
  },
  companyId: r.company_id,
  tokenVersion: r.token_version,
  revoked: r.revoked_at !== null,
});

@Injectable()
export class DevicesRepository {
  constructor(private readonly db: DatabaseService) {}

  async findById(id: string): Promise<DeviceRecord | null> {
    const row = await this.db.one<DeviceRow>(`SELECT ${COLUMNS} FROM devices WHERE id = $1`, [id]);
    return row ? toRecord(row) : null;
  }

  async create(input: {
    companyId: string;
    supportPointId: string;
    name: string;
    assignedBy: string;
  }): Promise<DeviceRecord> {
    const row = await this.db.one<DeviceRow>(
      `INSERT INTO devices (company_id, support_point_id, name, assigned_by)
       VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
      [input.companyId, input.supportPointId, input.name, input.assignedBy],
    );
    return toRecord(row!);
  }

  /** Moves the device (possibly to the same point) and bumps token_version so older tokens stop working. */
  async reassign(input: {
    id: string;
    supportPointId: string;
    name: string;
    assignedBy: string;
  }): Promise<DeviceRecord> {
    const row = await this.db.one<DeviceRow>(
      `UPDATE devices
         SET support_point_id = $2, name = $3, assigned_by = $4, assigned_at = now(),
             token_version = token_version + 1, revoked_at = NULL, updated_at = now()
       WHERE id = $1 RETURNING ${COLUMNS}`,
      [input.id, input.supportPointId, input.name, input.assignedBy],
    );
    return toRecord(row!);
  }

  async touchLastSeen(id: string): Promise<void> {
    await this.db.query(`UPDATE devices SET last_seen_at = now() WHERE id = $1`, [id]);
  }

  async listByCompany(companyId: string): Promise<Device[]> {
    const rows = await this.db.query<DeviceRow>(
      `SELECT ${COLUMNS} FROM devices WHERE company_id = $1 AND revoked_at IS NULL ORDER BY name`,
      [companyId],
    );
    return rows.map((r) => toRecord(r).device);
  }
}
