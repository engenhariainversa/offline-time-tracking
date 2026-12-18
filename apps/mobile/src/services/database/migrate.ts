import type { SqlDatabase } from './sql-database';
import { MIGRATIONS } from './migrations';

/** Applies the migrations above PRAGMA user_version, each in its own transaction. Returns the new version. */
export async function migrate(db: SqlDatabase, list: readonly string[] = MIGRATIONS): Promise<number> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < list.length) {
    const next = version + 1;
    const sql = list[version]!;
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.exec(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
  return version;
}
