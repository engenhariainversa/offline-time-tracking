// Stage 2 integration tests: support points and employees CRUD, device revoke, sync batches and admin reads.
import type { INestApplication } from '@nestjs/common';
import {
  assignDeviceResponse,
  deviceListResponse,
  employeeListResponse,
  employeeResponse,
  errorBody,
  loginResponse,
  nextEmployeeCodeResponse,
  supportPointResponse,
  syncBatchDetailResponse,
  syncBatchListResponse,
  syncBatchResponse,
} from '@repo/api-contract';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seed } from '../src/db/seed';
import { seedDev } from '../src/db/seed.dev';
import { createTestApp, resetDatabase, sql, testDatabaseUrl } from './helpers';

const SETUP_TOKEN = 'stage2-test-setup-token-with-more-than-32-chars';
const ADMIN = { email: 'admin@ott.local', password: 'correct horse battery staple', name: 'Administrator' };

let app: INestApplication;
let http: ReturnType<typeof request>;
let auth: { Authorization: string };
let other: { auth: { Authorization: string }; pointId: string };

async function login(email: string, password: string) {
  const res = await http.post('/auth/login').send({ email, password }).expect(200);
  return { Authorization: `Bearer ${loginResponse.parse(res.body).accessToken}` };
}

/** A second company with its own admin and one support point, for isolation checks. */
async function otherCompany() {
  const [company] = await sql<{ id: string }>(`INSERT INTO companies (name) VALUES ('Other Co') RETURNING id`);
  await sql(
    `INSERT INTO admin_users (company_id, name, email, password_hash) VALUES ($1, 'Other', 'other@ott.local', $2)`,
    [company!.id, bcrypt.hashSync('other-admin-password-123', 4)],
  );
  const [point] = await sql<{ id: string }>(
    `INSERT INTO support_points (company_id, name) VALUES ($1, 'Other P') RETURNING id`,
    [company!.id],
  );
  return { auth: await login('other@ott.local', 'other-admin-password-123'), pointId: point!.id };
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
  auth = await login(ADMIN.email, ADMIN.password);
  other = await otherCompany();
});

afterAll(async () => {
  await app?.close();
});

describe('support points CRUD', () => {
  it('creates with the default time zone, updates and refuses a duplicate name', async () => {
    const created = supportPointResponse.parse(
      (await http.post('/support-points').set(auth).send({ name: 'North Gate' }).expect(201)).body,
    ).supportPoint;
    expect(created.timeZone).toBe('America/Sao_Paulo');
    const updated = supportPointResponse.parse(
      (
        await http
          .patch(`/support-points/${created.id}`)
          .set(auth)
          .send({ address: 'Road 1', timeZone: 'America/Manaus', active: false })
          .expect(200)
      ).body,
    ).supportPoint;
    expect(updated).toMatchObject({ name: 'North Gate', address: 'Road 1', timeZone: 'America/Manaus', active: false });
    const dup = await http.post('/support-points').set(auth).send({ name: 'North Gate' }).expect(409);
    expect(errorBody.parse(dup.body).code).toBe('SUPPORT_POINT_NAME_TAKEN');
    await http.post('/support-points').set(auth).send({ name: 'X', timeZone: 'Mars/Olympus' }).expect(400);
  });

  it("answers 404 for another company's point", async () => {
    await http.patch(`/support-points/${other.pointId}`).set(auth).send({ name: 'Hijack' }).expect(404);
  });
});

describe('employees CRUD', () => {
  let pointId: string;
  beforeAll(async () => {
    pointId = (await http.get('/support-points').set(auth)).body.supportPoints[0].id;
  });

  it('creates with a code, refuses a taken code and frees it on deactivation', async () => {
    const free = nextEmployeeCodeResponse.parse((await http.get('/employees/next-code').set(auth).expect(200)).body);
    expect(free.code).toBe(0);
    const a = employeeResponse.parse(
      (
        await http
          .post('/employees')
          .set(auth)
          .send({ name: 'Zé', code: 42, registration: 'Z42', supportPointId: pointId })
          .expect(201)
      ).body,
    ).employee;
    expect(a.code).toBe(42);
    const taken = await http
      .post('/employees')
      .set(auth)
      .send({ name: 'Other', code: 42, registration: 'Z43', supportPointId: pointId })
      .expect(409);
    expect(errorBody.parse(taken.body).code).toBe('EMPLOYEE_CODE_TAKEN');
    const regTaken = await http
      .post('/employees')
      .set(auth)
      .send({ name: 'Other', code: 43, registration: 'Z42', supportPointId: pointId })
      .expect(409);
    expect(errorBody.parse(regTaken.body).code).toBe('EMPLOYEE_REGISTRATION_TAKEN');
    await http
      .post('/employees')
      .set(auth)
      .send({ name: 'Bad', code: 10000, registration: 'B', supportPointId: pointId })
      .expect(400);

    await http.patch(`/employees/${a.id}`).set(auth).send({ active: false }).expect(200);
    await http
      .post('/employees')
      .set(auth)
      .send({ name: 'Reuse', code: 42, registration: 'Z44', supportPointId: pointId })
      .expect(201);
    const reactivate = await http.patch(`/employees/${a.id}`).set(auth).send({ active: true }).expect(409);
    expect(errorBody.parse(reactivate.body).code).toBe('EMPLOYEE_CODE_TAKEN');
  });

  it('filters the list and isolates companies', async () => {
    const list = employeeListResponse.parse((await http.get('/employees?q=Reuse').set(auth).expect(200)).body);
    expect(list.employees.map((e) => e.name)).toEqual(['Reuse']);
    const inactive = employeeListResponse.parse((await http.get('/employees?active=false').set(auth)).body);
    expect(inactive.employees.every((e) => !e.active)).toBe(true);
    await http
      .post('/employees')
      .set(auth)
      .send({ name: 'X', code: 7777, registration: 'X1', supportPointId: other.pointId })
      .expect(404);
    expect((await http.get('/employees').set(other.auth)).body.employees).toEqual([]);
  });
});

describe('sync batches', () => {
  let token: string;
  let deviceId: string;
  let pointId: string;
  let employee: { id: string; code: number };

  const entry = (over: Record<string, unknown> = {}) => ({
    id: randomUUID(),
    employeeId: employee.id,
    employeeCode: employee.code,
    supportPointId: pointId,
    recordedDeviceId: deviceId,
    recordedAt: new Date().toISOString(),
    tzOffsetMinutes: -180,
    sequence: 1,
    ...over,
  });
  const batch = (entries: unknown[], over: Record<string, unknown> = {}) => ({
    id: randomUUID(),
    sentAt: new Date().toISOString(),
    queueSize: 0,
    entries,
    ...over,
  });
  const send = (body: unknown, t = token) =>
    http
      .post('/device/sync-batches')
      .set('Authorization', `Bearer ${t}`)
      .set('X-App-Version', 'ios/0.2.0+5')
      .send(body);
  const pair = async () =>
    assignDeviceResponse.parse(
      (await http.post('/devices').set(auth).send({ name: 'Phone', supportPointId: pointId }).expect(200)).body,
    );

  beforeAll(async () => {
    pointId = (await http.get('/support-points').set(auth)).body.supportPoints[0].id;
    employee = (await http.get('/employees?active=true').set(auth)).body.employees[0];
    const paired = await pair();
    token = paired.deviceToken;
    deviceId = paired.device.id;
  });

  it('accepts entries and stores batch, items and entries', async () => {
    const body = batch([entry(), entry({ sequence: 2 })], { queueSize: 3 });
    const res = syncBatchResponse.parse((await send(body).expect(200)).body);
    expect(res).toMatchObject({
      batchId: body.id,
      replayed: false,
      counts: { accepted: 2, duplicate: 0, rejected: 0 },
    });
    const [b] = await sql('SELECT queue_size, app_version FROM sync_batches WHERE id = $1', [body.id]);
    expect(b).toEqual({ queue_size: 3, app_version: 'ios/0.2.0+5' });
    expect(await sql('SELECT 1 FROM time_entries WHERE batch_id = $1', [body.id])).toHaveLength(2);
    expect(await sql('SELECT 1 FROM sync_batch_items WHERE batch_id = $1', [body.id])).toHaveLength(2);
  });

  it('replays the same batch id without writing anything new', async () => {
    const body = batch([entry()]);
    await send(body).expect(200);
    const again = syncBatchResponse.parse((await send(body).expect(200)).body);
    expect(again.replayed).toBe(true);
    expect(again.counts.accepted).toBe(1);
    expect(again.results).toEqual([{ id: body.entries[0]!.id, status: 'accepted', reason: null }]);
    expect(await sql('SELECT 1 FROM time_entries WHERE id = $1', [body.entries[0]!.id])).toHaveLength(1);
    expect(await sql('SELECT 1 FROM sync_batches WHERE id = $1', [body.id])).toHaveLength(1);
  });

  it('answers duplicate for an entry already stored by another batch, ID_CONFLICT when contents differ', async () => {
    const e = entry();
    await send(batch([e])).expect(200);
    const dup = syncBatchResponse.parse((await send(batch([e])).expect(200)).body);
    expect(dup.results[0]).toEqual({ id: e.id, status: 'duplicate', reason: null });
    const conflict = syncBatchResponse.parse(
      (await send(batch([{ ...e, recordedAt: '2026-01-01T00:00:00Z' }])).expect(200)).body,
    );
    expect(conflict.results[0]!.reason).toBe('ID_CONFLICT');
  });

  it('serializes two concurrent sends of the same batch', async () => {
    const body = batch([entry()]);
    const [a, b] = await Promise.all([send(body), send(body)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect([a.body.replayed, b.body.replayed].sort()).toEqual([false, true]);
  });

  it("rejects an unknown employee and another company's point, accepts the rest", async () => {
    const res = syncBatchResponse.parse(
      (
        await send(
          batch([
            entry(),
            entry({ employeeId: randomUUID(), sequence: 2 }),
            entry({ supportPointId: other.pointId, sequence: 3 }),
          ]),
        ).expect(200)
      ).body,
    );
    expect(res.results.map((r) => r.reason)).toEqual([null, 'EMPLOYEE_NOT_FOUND', 'SUPPORT_POINT_NOT_FOUND']);
    expect(res.counts).toEqual({ accepted: 1, duplicate: 0, rejected: 2 });
  });

  it('refuses an empty batch and more than 200 entries', async () => {
    await send(batch([])).expect(400);
    await send(batch(Array.from({ length: 201 }, (_, i) => entry({ sequence: i })))).expect(400);
  });

  it('admin sees the device syncs and the entries of a sync; other company gets 404', async () => {
    const body = batch([entry(), entry({ employeeId: randomUUID(), sequence: 2 })]);
    await send(body).expect(200);
    const list = syncBatchListResponse.parse(
      (await http.get(`/devices/${deviceId}/sync-batches?limit=2`).set(auth).expect(200)).body,
    );
    expect(list.batches[0]!.id).toBe(body.id);
    expect(list.nextBefore).not.toBeNull();
    const detail = syncBatchDetailResponse.parse(
      (await http.get(`/sync-batches/${body.id}`).set(auth).expect(200)).body,
    );
    expect(detail.items.map((i) => i.status)).toEqual(['accepted', 'rejected']);
    expect(detail.items[0]!.employeeName).toBeTruthy();
    expect(detail.items[1]!.employeeName).toBeNull();
    expect(detail.device.id).toBe(deviceId);
    await http.get(`/sync-batches/${body.id}`).set(other.auth).expect(404);
    await http.get(`/devices/${deviceId}/sync-batches`).set(other.auth).expect(404);

    const devices = deviceListResponse.parse((await http.get('/devices').set(auth)).body);
    const d = devices.devices.find((x) => x.id === deviceId)!;
    expect(d.lastSyncAt).not.toBeNull();
    expect(d.appVersion).toBe('ios/0.2.0+5');
    expect(d.status).toBe('active');
  });

  it('revoke stops the device at once and shows it as revoked', async () => {
    const phone = await pair();
    await http.post(`/devices/${phone.device.id}/revoke`).set(other.auth).expect(404);
    const res = await http.post(`/devices/${phone.device.id}/revoke`).set(auth).expect(200);
    expect(res.body.device.status).toBe('revoked');
    const denied = await send(batch([entry()]), phone.deviceToken).expect(401);
    expect(errorBody.parse(denied.body).code).toBe('DEVICE_REVOKED');
  });
});
