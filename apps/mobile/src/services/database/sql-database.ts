// Port over SQLite. The app uses expo-sqlite (expo-sqlite-database.ts); the `logic` tests use Node's built-in
// node:sqlite (test/node-sqlite-database.js), so repositories run real SQL in plain Node.
export type SqlValue = string | number | null;
export interface RunResult {
  changes: number;
  lastInsertRowId: number;
}
export interface SqlDatabase {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<RunResult>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  /** Exclusive transaction: only `tx` runs inside it; other callers wait. Rolls back if `fn` throws. */
  transaction<T>(fn: (tx: SqlDatabase) => Promise<T>): Promise<T>;
}
