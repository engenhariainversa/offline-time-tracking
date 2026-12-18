// First admin (/setup): deploy-kit nestjs-api-baseline, auth → "Primeiro acesso" (password variant).
import type { NestExpressApplication } from '@nestjs/platform-express';
import { errorBody, loginResponse, meResponse, setupResponse, setupStatusResponse } from '@repo/api-contract';
import type request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RateLimiter } from '../src/common/rate-limiter';
import { SETUP_GLOBAL_LIMITER, SETUP_IP_LIMITER } from '../src/setup/setup.service';
import { createTestApp, resetDatabase, sql } from './helpers';

const TOKEN = 'test-setup-token-with-more-than-32-characters';
const ADMIN = {
  token: TOKEN,
  name: 'First Admin',
  email: 'admin@example.com',
  password: 'a-long-and-unusual-passphrase',
  companyName: 'Acme Field Services',
};

let app: NestExpressApplication;
let http: ReturnType<typeof request>;
let n = 0;
/** Each case posts from its own client IP (X-Forwarded-For, TRUST_PROXY=1): the per-IP limit is 5/min. */
const ip = () => `203.0.113.${++n}`;
const post = (body: object, from = ip()) => http.post('/setup').set('X-Forwarded-For', from).send(body);
const status = async () => setupStatusResponse.parse((await http.get('/setup/status').expect(200)).body);

beforeAll(async () => {
  await resetDatabase();
  ({ app, http } = await createTestApp({
    SETUP_TOKEN: TOKEN,
    STAFF_BOOTSTRAP_EMAILS: 'admin@example.com, Second@Example.com',
    TRUST_PROXY: '1',
  }));
});

beforeEach(async () => {
  await resetDatabase();
  app.get<RateLimiter>(SETUP_IP_LIMITER).reset();
  app.get<RateLimiter>(SETUP_GLOBAL_LIMITER).reset();
});

afterAll(async () => {
  await app?.close();
});

describe('GET /setup/status', () => {
  it('is required on an empty database and not cached', async () => {
    const res = await http.get('/setup/status').expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(setupStatusResponse.parse(res.body)).toEqual({ required: true, needsCompany: true });
  });

  it('is not required once an admin exists, even without the setup mark', async () => {
    const [company] = await sql<{ id: string }>(`INSERT INTO companies (name) VALUES ('C') RETURNING id`);
    await sql(`INSERT INTO admin_users (company_id, name, email, password_hash) VALUES ($1, 'A', 'a@x.dev', 'x')`, [
      company!.id,
    ]);
    expect(await status()).toEqual({ required: false, needsCompany: false });
  });
});

describe('POST /setup', () => {
  it('creates the first admin and its company, records the mark, then the admin signs in', async () => {
    const from = ip();
    const res = await post({ ...ADMIN, email: '  Admin@Example.com ' }, from).expect(201);
    expect(setupResponse.parse(res.body)).toEqual({ email: 'admin@example.com' });

    const [mark] = await sql<{ admin_email: string; ip: string; token_source: string }>(
      `SELECT admin_email, ip, token_source FROM admin_setup`,
    );
    expect(mark).toEqual({ admin_email: 'admin@example.com', ip: from, token_source: 'env' });
    expect(JSON.stringify(await sql('SELECT * FROM admin_setup'))).not.toContain(TOKEN);
    expect(await status()).toEqual({ required: false, needsCompany: false });

    const login = loginResponse.parse(
      (await http.post('/auth/login').send({ email: ADMIN.email, password: ADMIN.password }).expect(200)).body,
    );
    const me = meResponse.parse(
      (await http.get('/auth/me').set('Authorization', `Bearer ${login.accessToken}`).expect(200)).body,
    );
    expect(me.admin.name).toBe('First Admin');
    expect(me.company.name).toBe('Acme Field Services');
  });

  it('joins the existing company when there is one (companyName is ignored)', async () => {
    const [company] = await sql<{ id: string }>(`INSERT INTO companies (name) VALUES ('Existing') RETURNING id`);
    expect(await status()).toEqual({ required: true, needsCompany: false });
    const { companyName: _ignored, ...withoutCompany } = ADMIN;
    await post(withoutCompany).expect(201);
    const admins = await sql<{ company_id: string }>(`SELECT company_id FROM admin_users`);
    expect(admins).toEqual([{ company_id: company!.id }]);
    expect(await sql(`SELECT id FROM companies`)).toHaveLength(1);
  });

  it('requires companyName while no company exists', async () => {
    const { companyName: _missing, ...withoutCompany } = ADMIN;
    const res = await post(withoutCompany).expect(400);
    expect(errorBody.parse(res.body).code).toBe('BAD_REQUEST');
    expect(await sql(`SELECT id FROM admin_users`)).toHaveLength(0);
  });

  it('wrong token: 401 SETUP_TOKEN_INVALID and nothing created', async () => {
    const res = await post({ ...ADMIN, token: 'wrong' }).expect(401);
    expect(errorBody.parse(res.body).code).toBe('SETUP_TOKEN_INVALID');
    expect(await sql(`SELECT id FROM admin_users`)).toHaveLength(0);
    expect(await sql(`SELECT id FROM companies`)).toHaveLength(0);
  });

  it('email outside STAFF_BOOTSTRAP_EMAILS: 403 SETUP_EMAIL_NOT_ALLOWED (only after the token)', async () => {
    const res = await post({ ...ADMIN, email: 'outsider@example.com' }).expect(403);
    expect(errorBody.parse(res.body).code).toBe('SETUP_EMAIL_NOT_ALLOWED');
    const noToken = await post({ ...ADMIN, token: 'wrong', email: 'outsider@example.com' }).expect(401);
    expect(errorBody.parse(noToken.body).code).toBe('SETUP_TOKEN_INVALID');
    await post({ ...ADMIN, email: 'second@example.com' }).expect(201);
  });

  it('refuses short, common and email-based passwords', async () => {
    expect(errorBody.parse((await post({ ...ADMIN, password: 'short' }).expect(400)).body).code).toBe('BAD_REQUEST');
    expect(errorBody.parse((await post({ ...ADMIN, password: 'password1234' }).expect(400)).body).code).toBe(
      'WEAK_PASSWORD',
    );
    expect(errorBody.parse((await post({ ...ADMIN, password: 'admin@example.com1' }).expect(400)).body).code).toBe(
      'WEAK_PASSWORD',
    );
    expect(await sql(`SELECT id FROM admin_users`)).toHaveLength(0);
  });

  it('stores only a bcrypt hash of the password', async () => {
    await post(ADMIN).expect(201);
    const [row] = await sql<{ password_hash: string }>(`SELECT password_hash FROM admin_users`);
    expect(row!.password_hash).toMatch(/^\$2[aby]\$12\$/);
    expect(row!.password_hash).not.toContain(ADMIN.password);
  });

  it('concurrent setups create exactly one admin', async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => post(ADMIN)));
    expect(results.map((r) => r.status).sort()).toEqual([201, 410, 410, 410, 410]);
    expect(await sql(`SELECT id FROM admin_users`)).toHaveLength(1);
    expect(await sql(`SELECT id FROM admin_setup`)).toHaveLength(1);
    expect(await sql(`SELECT id FROM companies`)).toHaveLength(1);
  });

  it('closes for good: 410 SETUP_CLOSED with the right token, even after the admins are deleted', async () => {
    await post(ADMIN).expect(201);
    const again = await post({ ...ADMIN, email: 'second@example.com' }).expect(410);
    expect(errorBody.parse(again.body).code).toBe('SETUP_CLOSED');
    await sql(`DELETE FROM admin_users`);
    expect((await status()).required).toBe(false);
    await post(ADMIN).expect(410);
  });

  it('per-IP limit: the sixth attempt in a minute gets 429 RATE_LIMITED', async () => {
    const same = ip();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await post({ ...ADMIN, token: 'wrong' }, same)).status);
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it('global ceiling: 30 attempts per 15 minutes across every IP', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await post({ ...ADMIN, token: 'wrong' })).status);
    expect(statuses.filter((s) => s === 401)).toHaveLength(30);
    expect(statuses.at(-1)).toBe(429);
  });
});
