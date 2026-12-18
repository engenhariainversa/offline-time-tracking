// Shared setup of the integration tests: the real Nest app over a real Postgres (DATABASE_URL_TEST).
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { loadDevEnv } from '../src/config/load-env';
import { configureApp } from '../src/configure-app';
import { migrate } from '../src/db/migrate';

loadDevEnv();

export function testDatabaseUrl(): string {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) throw new Error('DATABASE_URL_TEST is not set (see .env.example).');
  return url;
}

/** Drops everything and applies every migration: each test file starts from an empty, current schema. */
export async function resetDatabase(url = testDatabaseUrl()): Promise<void> {
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await client.end();
  await migrate(url, () => undefined);
}

/** Runs SQL against the test database (fixtures and assertions). */
export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: testDatabaseUrl() });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}

/** Boots the app as main.ts does, against the test database. Set extra env vars before calling it. */
export async function createTestApp(env: Record<string, string> = {}) {
  process.env.DATABASE_URL = testDatabaseUrl();
  process.env.JWT_SECRET ??= 'test-secret-at-least-16-chars';
  process.env.NODE_ENV = 'test';
  Object.assign(process.env, env);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.init();
  return { app, http: request(app.getHttpServer()) };
}
