import * as SQLite from 'expo-sqlite';
import type { RunResult, SqlDatabase, SqlValue } from './sql-database';

type Txn = Parameters<Parameters<SQLite.SQLiteDatabase['withExclusiveTransactionAsync']>[0]>[0];

function wrap(db: SQLite.SQLiteDatabase | Txn): Omit<SqlDatabase, 'transaction'> {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SqlValue[] = []): Promise<RunResult> => {
      const r = await db.runAsync(sql, params);
      return { changes: r.changes, lastInsertRowId: r.lastInsertRowId };
    },
    all: <T>(sql: string, params: SqlValue[] = []) => db.getAllAsync<T>(sql, params),
    first: async <T>(sql: string, params: SqlValue[] = []) => (await db.getFirstAsync<T>(sql, params)) ?? null,
  };
}

export async function openExpoDatabase(name = 'ott.db'): Promise<SqlDatabase> {
  const db = await SQLite.openDatabaseAsync(name);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const self: SqlDatabase = {
    ...wrap(db),
    async transaction<T>(fn: (tx: SqlDatabase) => Promise<T>): Promise<T> {
      let out!: T;
      await db.withExclusiveTransactionAsync(async (txn) => {
        const tx: SqlDatabase = { ...wrap(txn), transaction: (inner) => inner(tx) };
        out = await fn(tx);
      });
      return out;
    },
  };
  return self;
}
