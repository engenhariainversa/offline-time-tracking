import { Injectable } from '@nestjs/common';
import type {
  SyncBatch,
  SyncBatchBody,
  SyncBatchDetailResponse,
  SyncBatchListQuery,
  SyncBatchListResponse,
  SyncBatchResponse,
  SyncItemStatus,
} from '@repo/api-contract';
import { ApiException, notFound } from '../common/api-exception';
import { DatabaseService } from '../database/database.service';
import { DevicesRepository, type DeviceRecord } from '../devices/devices.repository';
import { EmployeesRepository } from '../employees/employees.repository';
import { SupportPointsRepository } from '../support-points/support-points.repository';
import { computeFlags } from './flags';
import { SyncRepository, type BatchRow } from './sync.repository';

const toBatch = (b: BatchRow): SyncBatch => ({
  id: b.id,
  deviceId: b.device_id,
  supportPointId: b.support_point_id,
  deviceSentAt: b.device_sent_at.toISOString(),
  receivedAt: b.received_at.toISOString(),
  clockSkewMs: Number(b.clock_skew_ms),
  entryCount: b.entry_count,
  acceptedCount: b.accepted_count,
  duplicateCount: b.duplicate_count,
  rejectedCount: b.rejected_count,
  queueSize: b.queue_size,
  appVersion: b.app_version,
});

@Injectable()
export class SyncService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repo: SyncRepository,
    private readonly employees: EmployeesRepository,
    private readonly devices: DevicesRepository,
    private readonly supportPoints: SupportPointsRepository,
  ) {}

  /**
   * Stores a batch from the phone. Idempotent: the same batch id returns the stored result (`replayed`), and an
   * entry id already stored answers `duplicate` (the phone treats it as synced). Nothing is half-written.
   */
  async upload(record: DeviceRecord, body: SyncBatchBody, appVersion: string | null): Promise<SyncBatchResponse> {
    return this.db.transaction(async (tx) => {
      // Two sends of the same batch wait for each other; the second sees the first's rows.
      await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [body.id]);
      const existing = await this.repo.findBatch(tx, body.id);
      if (existing) {
        if (existing.company_id !== record.companyId) {
          throw new ApiException(409, 'BATCH_ID_CONFLICT', 'This batch id is already in use.');
        }
        const items = await this.repo.itemsOf(tx, body.id);
        return {
          batchId: existing.id,
          receivedAt: existing.received_at.toISOString(),
          clockSkewMs: Number(existing.clock_skew_ms),
          replayed: true,
          results: items.map((i) => ({ id: i.entry_id, status: i.status, reason: i.reason })),
          counts: {
            accepted: existing.accepted_count,
            duplicate: existing.duplicate_count,
            rejected: existing.rejected_count,
          },
        };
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

      const items: {
        entry: SyncBatchBody['entries'][number];
        position: number;
        status: SyncItemStatus;
        reason: string | null;
      }[] = [];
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
      const counts = { accepted: count('accepted'), duplicate: count('duplicate'), rejected: count('rejected') };
      await this.repo.setCounts(tx, body.id, counts.accepted, counts.duplicate, counts.rejected);
      await this.repo.markDeviceSynced(tx, record.device.id, appVersion);
      return {
        batchId: body.id,
        receivedAt: receivedAt.toISOString(),
        clockSkewMs: skewMs,
        replayed: false,
        results: items.map((i) => ({ id: i.entry.id, status: i.status, reason: i.reason })),
        counts,
      };
    });
  }

  async listByDevice(companyId: string, deviceId: string, query: SyncBatchListQuery): Promise<SyncBatchListResponse> {
    if (!(await this.devices.findInCompany(deviceId, companyId))) throw notFound('Device not found.');
    const rows = await this.repo.listByDevice(deviceId, companyId, query.before ?? null, query.limit);
    const page = rows.slice(0, query.limit);
    return {
      batches: page.map(toBatch),
      nextBefore: rows.length > query.limit ? page[page.length - 1]!.received_at.toISOString() : null,
    };
  }

  async detail(companyId: string, batchId: string): Promise<SyncBatchDetailResponse> {
    const batch = await this.repo.findBatchInCompany(batchId, companyId);
    if (!batch) throw notFound('Sync batch not found.');
    const [device, supportPoint, items] = await Promise.all([
      this.devices.findInCompany(batch.device_id, companyId),
      this.supportPoints.findInCompany(batch.support_point_id, companyId),
      this.repo.detailItems(batchId, companyId),
    ]);
    if (!device || !supportPoint) throw notFound('Sync batch not found.');
    return {
      batch: toBatch(batch),
      device: device.device,
      supportPoint,
      items: items.map((i) => ({
        entryId: i.entry_id,
        position: i.position,
        status: i.status,
        reason: i.reason,
        employeeId: i.employee_id,
        employeeCode: i.payload.employeeCode,
        employeeName: i.employee_name,
        supportPointId: i.payload.supportPointId,
        recordedDeviceId: i.payload.recordedDeviceId,
        recordedAt: i.payload.recordedAt,
        tzOffsetMinutes: i.payload.tzOffsetMinutes,
        flags: i.flags ?? [],
      })),
    };
  }
}
