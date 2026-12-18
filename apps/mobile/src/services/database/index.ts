// App singleton: opened and migrated once. Never cleared by a device reset (spec §7.1).
import { migrate } from './migrate';
import { openExpoDatabase } from './expo-sqlite-database';
import type { SqlDatabase } from './sql-database';

let opening: Promise<SqlDatabase> | null = null;
export function getDatabase(): Promise<SqlDatabase> {
  opening ??= openExpoDatabase().then(async (db) => {
    await migrate(db);
    return db;
  });
  return opening;
}
export type { SqlDatabase, SqlValue } from './sql-database';
