// Plain SQL migration runner (no ORM). Applies every migrations/*.sql file not yet recorded in
// schema_migrations, in file-name order, each inside its own transaction. An advisory lock makes
// concurrent runs (two deploys, a developer and a container) wait instead of racing.
//   dev:  pnpm --filter api db:migrate
//   prod: docker compose run --rm --no-deps api node apps/api/dist/db/migrate.js
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { loadDevEnv } from '../config/load-env';
import { databaseUrl } from './database-url';

const MIGRATIONS_DIR = join(__dirname, '..', '..', 'migrations');
const LOCK_ID = 7_141_812; // arbitrary, constant per project

export async function migrate(connectionString = databaseUrl(), log: (msg: string) => void = console.log) {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name        text PRIMARY KEY,
        checksum    text NOT NULL,
        applied_at  timestamptz NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query<{ name: string; checksum: string }>(
      'SELECT name, checksum FROM schema_migrations',
    );
    const applied = new Map(rows.map((r) => [r.name, r.checksum]));

    const files = readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    let count = 0;
    for (const file of files) {
      const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const previous = applied.get(file);
      if (previous) {
        if (previous !== checksum)
          throw new Error(`Migration ${file} was edited after being applied. Add a new migration instead.`);
        continue;
      }
      log(`Applying ${file}`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [file, checksum]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${(err as Error).message}`);
      }
      count++;
    }
    log(count ? `Applied ${count} migration(s).` : 'Database is up to date.');
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => undefined);
    await client.end();
  }
}

if (require.main === module) {
  loadDevEnv();
  migrate().catch((err: Error) => {
    console.error(err.message);
    process.exit(1);
  });
}
