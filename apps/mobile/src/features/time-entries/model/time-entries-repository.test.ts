import { randomUUID } from 'expo-crypto';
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
