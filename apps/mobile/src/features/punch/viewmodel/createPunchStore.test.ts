import type { Employee } from '@repo/api-contract';
import { createTimeEntriesRepository } from '@/features/time-entries/model/time-entries-repository';
import { migrate } from '@/services/database/migrate';
import { openNodeDatabase } from '../../../../test/node-sqlite-database';
import { createPunchStore, type PunchDeps } from './createPunchStore';

const ANA: Employee = {
  id: 'emp-ana',
  supportPointId: 'sp',
  name: 'Ana Souza',
  code: 42,
  registration: '1',
  role: null,
  active: true,
};

async function setup(over: Partial<PunchDeps> = {}) {
  const db = openNodeDatabase();
  await migrate(db);
  const repo = createTimeEntriesRepository(db);
  let clock = new Date('2026-12-18T11:00:00Z');
  let n = 0;
  const recorded = jest.fn();
  const store = createPunchStore({
    repo,
    getEmployees: () => [ANA],
    getAssignment: () => ({ deviceId: 'dev', supportPointId: 'sp' }),
    onRecorded: recorded,
    now: () => clock,
    uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    ...over,
  });
  const type = async (code: string) => {
    for (const d of code) store.getState().press(d);
    await store.getState().submit();
  };
  return { store, repo, type, recorded, tick: (ms: number) => (clock = new Date(clock.getTime() + ms)) };
}

it('shows the employee name while typing a known code', async () => {
  const s = await setup();
  for (const d of '042') s.store.getState().press(d);
  expect(s.store.getState().match?.name).toBe('Ana Souza');
  s.store.getState().erase();
  expect(s.store.getState().match).toBeNull();
});

it('records a known code offline and shows the name', async () => {
  const s = await setup();
  await s.type('0042');
  expect(s.store.getState().outcome).toMatchObject({ kind: 'recorded', employeeName: 'Ana Souza' });
  expect(s.store.getState().input).toBe('');
  expect(await s.repo.counts()).toEqual({ pending: 1, inBatch: 0, rejected: 0 });
  expect(s.recorded).toHaveBeenCalledTimes(1);
});

it('ignores a repeat within 60 s and records after', async () => {
  const s = await setup();
  await s.type('42');
  s.tick(30_000);
  await s.type('42');
  expect(s.store.getState().outcome).toMatchObject({ kind: 'repeat' });
  s.tick(31_000);
  await s.type('42');
  expect(s.store.getState().outcome).toMatchObject({ kind: 'recorded' });
  expect((await s.repo.counts()).pending).toBe(2);
});

it('refuses an unknown code and records nothing', async () => {
  const s = await setup();
  await s.type('9');
  expect(s.store.getState().outcome).toEqual({ kind: 'unknown', code: 9 });
  expect((await s.repo.counts()).pending).toBe(0);
});

it('undo removes the entry it just recorded', async () => {
  const s = await setup();
  await s.type('42');
  await s.store.getState().undo();
  expect((await s.repo.counts()).pending).toBe(0);
  expect(s.store.getState().outcome).toBeNull();
});

it('ignores submit with an empty input', async () => {
  const s = await setup();
  await s.store.getState().submit();
  expect(s.store.getState().outcome).toBeNull();
});
