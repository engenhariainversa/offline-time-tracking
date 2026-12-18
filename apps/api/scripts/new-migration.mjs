#!/usr/bin/env node
// Creates an empty SQL migration with a UTC timestamp prefix, so names are never typed by hand:
//   pnpm --filter api db:migrate:new --name add_clock_records
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const i = process.argv.indexOf('--name');
const name = i > -1 ? process.argv[i + 1] : undefined;
if (!name || !/^[a-z0-9_]+$/.test(name)) {
  console.error('Usage: db:migrate:new --name <snake_case_name>');
  process.exit(1);
}
const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations', `${stamp}_${name}.sql`);
writeFileSync(file, `-- ${name.replace(/_/g, ' ')}\n`, { flag: 'wx' });
console.log(`Created ${file}`);
