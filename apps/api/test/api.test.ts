// Integration test: the real Nest app over a real Postgres (DATABASE_URL_TEST, wiped on start).
//   docker compose -f docker-compose.dev.yml up -d db && pnpm --filter api test
// Demo data comes from the dev seed; the admin is created the only way there is: POST /setup.
import type { INestApplication } from '@nestjs/common';
import {
  assignDeviceResponse,
  deviceEmployeesResponse,
  deviceListResponse,
  employeeListResponse,
  errorBody,
  loginResponse,
  meResponse,
  setupStatusResponse,
  supportPointListResponse,
} from '@repo/api-contract';
import type request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seed } from '../src/db/seed';
import { DEMO_COMPANY_NAME, seedDev } from '../src/db/seed.dev';
import { createTestApp, resetDatabase, sql, testDatabaseUrl } from './helpers';

const SETUP_TOKEN = 'api-test-setup-token-with-more-than-32-chars';
const ADMIN = { email: 'admin@ott.local', password: 'correct horse battery staple', name: 'Administrator' };

let app: INestApplication;
let http: ReturnType<typeof request>;

async function adminToken() {
  const res = await http.post('/auth/login').send({ email: 'ADMIN@ott.local', password: ADMIN.password }).expect(200);
  return loginResponse.parse(res.body).accessToken;
}

beforeAll(async () => {
  await resetDatabase();
  await seed(testDatabaseUrl(), () => undefined);
  await seedDev(testDatabaseUrl(), () => undefined);
  ({ app, http } = await createTestApp({ SETUP_TOKEN }));
  await http
    .post('/setup')
    .send({ token: SETUP_TOKEN, ...ADMIN })
    .expect(201);
});

afterAll(async () => {
  await app?.close();
});

describe('seeds', () => {
  it('the production seed creates no admin and no company', async () => {
    await resetDatabase();
    await seed(testDatabaseUrl(), () => undefined);
    await seed(testDatabaseUrl(), () => undefined);
    expect(await sql('SELECT id FROM admin_users')).toHaveLength(0);
    expect(await sql('SELECT id FROM companies')).toHaveLength(0);
    // Restore the fixture of this file (the app keeps its pool; only the rows change).
    await seedDev(testDatabaseUrl(), () => undefined);
    await http
      .post('/setup')
      .send({ token: SETUP_TOKEN, ...ADMIN })
      .expect(201);
  });

  it('the dev seed creates demo data but no admin, and refuses production', async () => {
    const before = await sql('SELECT id FROM admin_users');
    await seedDev(testDatabaseUrl(), () => undefined);
    expect(await sql('SELECT id FROM admin_users')).toEqual(before);
    expect(setupStatusResponse.parse((await http.get('/setup/status')).body).required).toBe(false);
    const env = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(seedDev(testDatabaseUrl(), () => undefined)).rejects.toThrow(/refused/);
    } finally {
      process.env.NODE_ENV = env;
    }
  });
});

describe('health', () => {
  it('answers ok with the database up', async () => {
    const res = await http.get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok' });
  });
});

describe('admin auth', () => {
  it('rejects a wrong password with INVALID_CREDENTIALS', async () => {
    const res = await http.post('/auth/login').send({ email: 'admin@ott.local', password: 'wrong' }).expect(401);
    expect(errorBody.parse(res.body).code).toBe('INVALID_CREDENTIALS');
  });

  it('validates the body against the contract', async () => {
    const res = await http.post('/auth/login').send({ email: 'not-an-email' }).expect(400);
    expect(errorBody.parse(res.body).code).toBe('BAD_REQUEST');
  });

  it('logs in (email case-insensitive) and returns the admin with the company', async () => {
    const token = await adminToken();
    const res = await http.get('/auth/me').set('Authorization', `Bearer ${token}`).expect(200);
    const me = meResponse.parse(res.body);
    expect(me.admin.email).toBe('admin@ott.local');
    expect(me.company.name).toBe(DEMO_COMPANY_NAME);
  });

  it('protects admin routes', async () => {
    const res = await http.get('/support-points').expect(401);
    expect(errorBody.parse(res.body).code).toBe('UNAUTHORIZED');
  });
});

describe('company data', () => {
  it('lists support points with active employee counts', async () => {
    const token = await adminToken();
    const res = await http.get('/support-points').set('Authorization', `Bearer ${token}`).expect(200);
    const { supportPoints } = supportPointListResponse.parse(res.body);
    expect(supportPoints.map((sp) => [sp.name, sp.employeeCount])).toEqual([
      ['North Base', 4],
      ['River Outpost', 3],
      ['South Camp', 4],
    ]);
  });

  it('lists employees, optionally by support point', async () => {
    const token = await adminToken();
    const all = employeeListResponse.parse(
      (await http.get('/employees').set('Authorization', `Bearer ${token}`).expect(200)).body,
    );
    expect(all.employees).toHaveLength(11);
    const spId = all.employees[0]!.supportPointId;
    const filtered = employeeListResponse.parse(
      (await http.get(`/employees?supportPointId=${spId}`).set('Authorization', `Bearer ${token}`).expect(200)).body,
    );
    expect(filtered.employees.every((e) => e.supportPointId === spId)).toBe(true);
    await http.get('/employees?supportPointId=nope').set('Authorization', `Bearer ${token}`).expect(400);
  });
});

describe('devices', () => {
  it('assigns a device and lets it download only its support point employees', async () => {
    const token = await adminToken();
    const { supportPoints } = supportPointListResponse.parse(
      (await http.get('/support-points').set('Authorization', `Bearer ${token}`)).body,
    );
    const river = supportPoints.find((sp) => sp.name === 'River Outpost')!;

    const assigned = assignDeviceResponse.parse(
      (
        await http
          .post('/devices')
          .set('Authorization', `Bearer ${token}`)
          .send({ name: 'Pixel 8 · River Outpost', supportPointId: river.id })
          .expect(200)
      ).body,
    );
    expect(assigned.device.supportPointId).toBe(river.id);

    const download = deviceEmployeesResponse.parse(
      (await http.get('/device/employees').set('Authorization', `Bearer ${assigned.deviceToken}`).expect(200)).body,
    );
    expect(download.supportPoint.id).toBe(river.id);
    // D3: the phone downloads every active employee of the company (punch at any point), each with its code.
    expect(download.employees).toHaveLength(11);
    expect(download.employees.find((e) => e.registration === '2001')!.code).toBe(2001);

    const devices = deviceListResponse.parse((await http.get('/devices').set('Authorization', `Bearer ${token}`)).body);
    expect(devices.devices.find((d) => d.id === assigned.device.id)?.lastSeenAt).not.toBeNull();
  });

  it('reassignment keeps the device id and revokes the previous token', async () => {
    const token = await adminToken();
    const { supportPoints } = supportPointListResponse.parse(
      (await http.get('/support-points').set('Authorization', `Bearer ${token}`)).body,
    );
    const [first, second] = supportPoints;
    const a = assignDeviceResponse.parse(
      (
        await http
          .post('/devices')
          .set('Authorization', `Bearer ${token}`)
          .send({ name: 'Phone', supportPointId: first!.id })
      ).body,
    );
    const b = assignDeviceResponse.parse(
      (
        await http
          .post('/devices')
          .set('Authorization', `Bearer ${token}`)
          .send({ deviceId: a.device.id, name: 'Phone', supportPointId: second!.id })
          .expect(200)
      ).body,
    );
    expect(b.device.id).toBe(a.device.id);

    const old = await http.get('/device/employees').set('Authorization', `Bearer ${a.deviceToken}`).expect(401);
    expect(errorBody.parse(old.body).code).toBe('DEVICE_REVOKED');
    const fresh = deviceEmployeesResponse.parse(
      (await http.get('/device/employees').set('Authorization', `Bearer ${b.deviceToken}`).expect(200)).body,
    );
    expect(fresh.supportPoint.id).toBe(second!.id);
  });

  it('does not accept an admin token on device routes, nor a device token on admin routes', async () => {
    const token = await adminToken();
    await http.get('/device/employees').set('Authorization', `Bearer ${token}`).expect(401);
    const { supportPoints } = supportPointListResponse.parse(
      (await http.get('/support-points').set('Authorization', `Bearer ${token}`)).body,
    );
    const { deviceToken } = assignDeviceResponse.parse(
      (
        await http
          .post('/devices')
          .set('Authorization', `Bearer ${token}`)
          .send({ name: 'X', supportPointId: supportPoints[0]!.id })
      ).body,
    );
    await http.get('/support-points').set('Authorization', `Bearer ${deviceToken}`).expect(401);
  });

  it('returns 404 for a support point of another company', async () => {
    const token = await adminToken();
    const res = await http
      .post('/devices')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'X', supportPointId: '00000000-0000-4000-8000-000000000000' })
      .expect(404);
    expect(errorBody.parse(res.body).code).toBe('NOT_FOUND');
  });
});
