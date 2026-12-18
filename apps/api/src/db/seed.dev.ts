// DEV seed (`db:seed:dev`): demo data for local work and tests: one company, 3 support points, 11 employees.
// The deploy never runs it, and it refuses NODE_ENV=production as a safeguard. Idempotent (fixed ids +
// ON CONFLICT), so it runs on every dev boot.
//
// No admin here either: in dev the first admin goes through the same /setup as production (token in the
// API log, or SETUP_TOKEN in .env) and joins this demo company.
import { Client } from 'pg';
import { loadDevEnv } from '../config/load-env';
import { databaseUrl } from './database-url';

export const DEMO_COMPANY_ID = '0b9f5a3e-6d1c-4a43-9a51-1d5d1f3c0001';
export const DEMO_COMPANY_NAME = 'Engenharia Inversa Field Services';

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

export async function seedDev(connectionString?: string, log: (msg: string) => void = console.log) {
  // Before anything else (even reading DATABASE_URL): production never gets demo data.
  if (process.env.NODE_ENV === 'production') throw new Error('db:seed:dev refused: NODE_ENV=production.');
  const client = new Client({ connectionString: connectionString ?? databaseUrl() });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`INSERT INTO companies (id, name, document) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`, [
      DEMO_COMPANY_ID,
      DEMO_COMPANY_NAME,
      '00.000.000/0001-00',
    ]);
    for (const sp of SUPPORT_POINTS) {
      await client.query(
        `INSERT INTO support_points (id, company_id, name, address) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
        [sp.id, DEMO_COMPANY_ID, sp.name, sp.address],
      );
    }
    for (const e of EMPLOYEES) {
      await client.query(
        `INSERT INTO employees (company_id, support_point_id, name, registration, role, code)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (company_id, registration) DO UPDATE SET code = EXCLUDED.code`,
        // Punch code = the 4-digit registration number, easy to remember in a demo.
        [DEMO_COMPANY_ID, SUPPORT_POINTS[e.sp]!.id, e.name, e.registration, e.role, Number(e.registration)],
      );
    }
    await client.query('COMMIT');
    log('Dev seed done: demo company, 3 support points, 11 employees. First admin: /setup in the admin panel.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  loadDevEnv();
  seedDev().catch((err: Error) => {
    console.error(err.message);
    process.exit(1);
  });
}
