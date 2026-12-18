// A TimeEntriesRepository whose every method first awaits the database singleton, so stores can be
// created at import time without opening SQLite.
import type { SqlDatabase } from '@/services/database/sql-database';
import { createTimeEntriesRepository, type TimeEntriesRepository } from './time-entries-repository';

export function lazyRepository(open: () => Promise<SqlDatabase>): TimeEntriesRepository {
  let repo: Promise<TimeEntriesRepository> | null = null;
  const get = () => (repo ??= open().then(createTimeEntriesRepository));
  return new Proxy({} as TimeEntriesRepository, {
    get:
      (_t, key: string) =>
      async (...args: unknown[]) => {
        const r = await get();
        return (r[key as keyof TimeEntriesRepository] as (...a: unknown[]) => unknown).apply(r, args);
      },
  });
}
