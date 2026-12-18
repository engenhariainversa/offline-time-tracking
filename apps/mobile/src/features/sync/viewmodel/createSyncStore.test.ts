import { randomUUID } from 'expo-crypto';
import { createTimeEntriesRepository, type NewEntry } from '@/features/time-entries/model/time-entries-repository';
import { createApiClient } from '@/services/api/client';
import { createMockTransport } from '@/services/api/mock';
import { migrate } from '@/services/database/migrate';
import { openNodeDatabase } from '../../../../test/node-sqlite-database';
import { createSyncStore } from './createSyncStore';

const ANA_ID = 'c3a1b2d4-0000-4000-8000-000000000001';

async function setup() {
  const db = openNodeDatabase();
  await migrate(db);
  const repo = createTimeEntriesRepository(db);
  const transport = createMockTransport();
  const api = createApiClient({ transport, baseUrl: 'http://mock', appHeader: 'ios/0.1.0+1' });
  const login = await api.login({ email: 'admin@ott.local', password: 'admin123' });
  const sp = (await api.supportPoints(login.accessToken)).supportPoints[0]!;
  const assigned = await api.assignDevice(login.accessToken, { name: 'Phone', supportPointId: sp.id });
  let clock = Date.parse('2026-12-18T11:00:00Z');
  const timers: unknown[] = [];
  const store = createSyncStore({
    repo,
    api,
    getDeviceToken: async () => assigned.deviceToken,
    now: () => clock,
    uuid: randomUUID,
    timers: { set: (fn) => timers.push(fn), clear: () => undefined },
  });
  const punch = (over: Partial<NewEntry> = {}) =>
    repo.insert({
      id: randomUUID(),
      employeeId: ANA_ID,
      employeeCode: 1001,
      employeeName: 'Ana Souza',
      supportPointId: sp.id,
      deviceId: assigned.device.id,
      recordedAt: new Date(clock).toISOString(),
      recordedAtMs: clock,
      tzOffsetMinutes: -180,
      ...over,
    });
  return { store, repo, transport, punch, tick: (ms: number) => (clock += ms) };
}

it('uploads pending entries in a batch with "Sync now"', async () => {
  const s = await setup();
  await s.punch();
  await s.punch();
  await s.store.getState().flush({ force: true });
  expect(s.store.getState().counts).toEqual({ pending: 0, inBatch: 0, rejected: 0 });
  await s.store.getState().loadBatches();
  expect(s.store.getState().batches).toHaveLength(1);
  expect(s.store.getState().batches[0]).toMatchObject({ status: 'done', entryCount: 2, acceptedCount: 2 });
  expect(s.transport.controls.stored().entries).toHaveLength(2);
});

it('keeps entries while offline and sends the same batch when back', async () => {
  const s = await setup();
  await s.punch();
  s.transport.controls.offline = true;
  await s.store.getState().flush({ force: true });
  expect(s.store.getState()).toMatchObject({ networkOk: false, counts: { pending: 0, inBatch: 1, rejected: 0 } });
  s.transport.controls.offline = false;
  await s.store.getState().flush({ force: true });
  expect(s.store.getState().counts).toEqual({ pending: 0, inBatch: 0, rejected: 0 });
  expect(s.transport.controls.stored().batches).toHaveLength(1);
});

it('is idempotent when the response is lost', async () => {
  const s = await setup();
  await s.punch();
  s.transport.controls.dropNextResponse = true;
  await s.store.getState().flush({ force: true });
  expect(s.store.getState().counts.inBatch).toBe(1);
  await s.store.getState().flush({ force: true });
  expect(s.store.getState().counts.inBatch).toBe(0);
  expect(s.transport.controls.stored()).toMatchObject({ batches: [expect.any(String)] });
  expect(s.transport.controls.stored().entries).toHaveLength(1);
});

it('automatic syncs leave entries inside the undo window', async () => {
  const s = await setup();
  await s.punch();
  await s.store.getState().flush();
  expect(s.store.getState().counts.pending).toBe(1);
  s.tick(11_000);
  await s.store.getState().flush();
  expect(s.store.getState().counts.pending).toBe(0);
});

it('marks an unknown employee as rejected with its reason', async () => {
  const s = await setup();
  await s.punch({ employeeId: '00000000-0000-4000-8000-00000000dead' });
  await s.store.getState().flush({ force: true });
  await s.store.getState().loadUnsynced();
  expect(s.store.getState().unsynced[0]).toMatchObject({ status: 'rejected', rejectReason: 'EMPLOYEE_NOT_FOUND' });
});
