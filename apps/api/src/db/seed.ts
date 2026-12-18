// Seed: one company, a few support points with employees, and one admin user. Idempotent (fixed
// ids + ON CONFLICT), so it can run on every dev boot and once on a fresh production database.
//   dev:  pnpm --filter api db:seed            (admin defaults: admin@ott.local / admin123)
//   prod: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... node apps/api/dist/db/seed.js
// The admin password is only set when the admin is created; re-running never resets it.
import bcrypt from 'bcryptjs';
import { Client } from 'pg';
import { loadDevEnv } from '../config/load-env';
import { databaseUrl } from './database-url';

const COMPANY_ID = '0b9f5a3e-6d1c-4a43-9a51-1d5d1f3c0001';

const SUPPORT_POINTS = [
  { id: '5e1d7c2a-1b8f-4c55-8f0e-2a7a0b6c1001', name: 'North Base', address: 'Highway BR-153, km 12' },
  { id: '5e1d7c2a-1b8f-4c55-8f0e-2a7a0b6c1002', name: 'River Outpost', address: 'Riverside Road, 400' },
  { id: '5e1d7c2a-1b8f-4c55-8f0e-2a7a0b6c1003', name: 'South Camp', address: 'Farm Road 7, Gate B' },
];

const EMPLOYEES: { sp: number; name: string; registration: string; role: string }[] = [
  { sp: 0, name: 'Ana Souza', registration: '1001', role: 'Supervisor' },
  { sp: 0, name: 'Bruno Lima', registration: '1002', role: 'Operator' },
  { sp: 0, name: 'Carla Mendes', registration: '1003', role: 'Operator' },
  { sp: 0, name: 'Diego Rocha', registration: '1004', role: 'Driver' },
  { sp: 1, name: 'Eduarda Alves', registration: '2001', role: 'Supervisor' },
  { sp: 1, name: 'Felipe Costa', registration: '2002', role: 'Operator' },
  { sp: 1, name: 'Gabriela Nunes', registration: '2003', role: 'Mechanic' },
  { sp: 2, name: 'Henrique Dias', registration: '3001', role: 'Supervisor' },
  { sp: 2, name: 'Isabela Freitas', registration: '3002', role: 'Operator' },
  { sp: 2, name: 'João Pereira', registration: '3003', role: 'Operator' },
  { sp: 2, name: 'Karina Ribeiro', registration: '3004', role: 'Cook' },
];

function adminCredentials() {
  const production = process.env.NODE_ENV === 'production';
  const email = process.env.SEED_ADMIN_EMAIL ?? (production ? undefined : 'admin@ott.local');
  const password = process.env.SEED_ADMIN_PASSWORD ?? (production ? undefined : 'admin123');
  if (!email || !password) throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required in production.');
  if (production && password.length < 12)
    throw new Error('SEED_ADMIN_PASSWORD must have at least 12 characters in production.');
  return { email: email.trim().toLowerCase(), password, name: process.env.SEED_ADMIN_NAME ?? 'Administrator' };
}

export async function seed(connectionString = databaseUrl(), log: (msg: string) => void = console.log) {
  const admin = adminCredentials();
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`INSERT INTO companies (id, name, document) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`, [
      COMPANY_ID,
      'Engenharia Inversa Field Services',
      '00.000.000/0001-00',
    ]);
    for (const sp of SUPPORT_POINTS) {
      await client.query(
        `INSERT INTO support_points (id, company_id, name, address) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
        [sp.id, COMPANY_ID, sp.name, sp.address],
      );
    }
    for (const e of EMPLOYEES) {
      await client.query(
        `INSERT INTO employees (company_id, support_point_id, name, registration, role)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (company_id, registration) DO NOTHING`,
        [COMPANY_ID, SUPPORT_POINTS[e.sp]!.id, e.name, e.registration, e.role],
      );
    }
    const hash = await bcrypt.hash(admin.password, 12);
    const { rowCount } = await client.query(
      `INSERT INTO admin_users (company_id, name, email, password_hash) VALUES ($1, $2, $3, $4)
       ON CONFLICT (lower(email)) DO NOTHING`,
      [COMPANY_ID, admin.name, admin.email, hash],
    );
    await client.query('COMMIT');
    log(`Seed done. Admin ${admin.email} ${rowCount ? 'created' : 'already existed (password unchanged)'}.`);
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
