import 'server-only';
import {
  deviceListResponse,
  employeeListResponse,
  errorBody,
  loginResponse,
  meResponse,
  setupResponse,
  setupStatusResponse,
  supportPointListResponse,
  type LoginBody,
  type SetupBody,
} from '@repo/api-contract';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { z } from 'zod';
import { requireSessionToken } from './session';

/** Server-side base URL of the API (inside docker compose: http://api:4050). */
const API_URL = (process.env.API_URL ?? 'http://localhost:4050').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<S extends z.ZodTypeAny>(
  path: string,
  schema: S,
  init: { method?: string; body?: unknown; token?: string | null; headers?: Record<string, string> } = {},
): Promise<z.infer<S>> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method: init.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
        ...init.headers,
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(503, 'API_UNREACHABLE', 'The API is unreachable. Try again in a moment.');
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = errorBody.safeParse(json);
    throw parsed.success
      ? new ApiError(res.status, parsed.data.code, parsed.data.error)
      : new ApiError(res.status, `HTTP_${res.status}`, `Unexpected API error (${res.status}).`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new ApiError(502, 'BAD_RESPONSE', 'Unexpected response from the API.');
  return parsed.data;
}

/** Authenticated GET for server components. An expired or invalid session goes back to /login. */
async function authed<S extends z.ZodTypeAny>(path: string, schema: S): Promise<z.infer<S>> {
  const token = await requireSessionToken();
  try {
    return await request(path, schema, { token });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) redirect('/logout');
    throw err;
  }
}

export const api = {
  login: (body: LoginBody) => request('/auth/login', loginResponse, { method: 'POST', body }),
  setupStatus: () => request('/setup/status', setupStatusResponse),
  /** `clientIp`: the browser's IP as nginx saw it, for the API's rate limit and setup record. */
  setup: (body: SetupBody, clientIp: string | null) =>
    request('/setup', setupResponse, {
      method: 'POST',
      body,
      headers: clientIp ? { 'X-Forwarded-For': clientIp } : {},
    }),
  // cache(): layout and page share one request per render.
  me: cache(() => authed('/auth/me', meResponse)),
  supportPoints: cache(() => authed('/support-points', supportPointListResponse)),
  employees: (supportPointId?: string) =>
    authed(
      `/employees${supportPointId ? `?supportPointId=${encodeURIComponent(supportPointId)}` : ''}`,
      employeeListResponse,
    ),
  devices: () => authed('/devices', deviceListResponse),
};
