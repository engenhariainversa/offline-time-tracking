// PRODUCTION seed (`db:seed`): runs on every deploy (after migrations) and on every dev boot.
//   dev:  pnpm --filter api db:seed
//   prod: node dist/db/seed.js   (one-off container, see README "Production")
//
// Only what production also needs (reference data, settings), idempotent (ON CONFLICT), in one transaction.
// Today that is nothing: OTT has no reference data yet, and the company is created by the first admin.
//
// NEVER here:
//   - an admin: the first admin is created at /setup in the admin panel with the SETUP_TOKEN, the others
//     by an admin. An admin in the seed means a fixed email or password in every environment;
//   - demo data (company, support points, employees): seed.dev.ts (`db:seed:dev`), never run by the deploy.
import { Client } from 'pg';
import { loadDevEnv } from '../config/load-env';
import { databaseUrl } from './database-url';

export async function seed(connectionString = databaseUrl(), log: (msg: string) => void = console.log) {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN');
    // Production reference data goes here, always with ON CONFLICT so re-running changes nothing.
    await client.query('COMMIT');
    log('Seed done (production: no reference data yet).');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  loadDevEnv();
  seed().catch((err: Error) => {
    console.error(err.message);
    process.exit(1);
  });
}
