import { openNodeDatabase } from '../../../test/node-sqlite-database';
import { migrate } from './migrate';
import { MIGRATIONS } from './migrations';

describe('migrate', () => {
  it('creates the schema on a fresh database and sets user_version', async () => {
    const db = openNodeDatabase();
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    const tables = await db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`);
    expect(tables.map((t) => t.name)).toEqual(expect.arrayContaining(['sync_batches', 'time_entries']));
  });

  it('is idempotent', async () => {
    const db = openNodeDatabase();
    await migrate(db);
    expect(await migrate(db)).toBe(MIGRATIONS.length);
  });

  it('rolls back a failing migration and keeps the previous version', async () => {
    const db = openNodeDatabase();
    await expect(migrate(db, [...MIGRATIONS, 'CREATE TABLE broken ('])).rejects.toThrow();
    expect((await db.first<{ user_version: number }>('PRAGMA user_version'))!.user_version).toBe(MIGRATIONS.length);
  });

  it('enforces the status check', async () => {
    const db = openNodeDatabase();
    await migrate(db);
    await expect(
      db.run(`INSERT INTO time_entries (id, employee_id, employee_code, employee_name, support_point_id, device_id,
        recorded_at, recorded_at_ms, tz_offset_minutes, status) VALUES ('a','e',1,'n','p','d','x',0,0,'lost')`),
    ).rejects.toThrow(/CHECK/);
  });
});
