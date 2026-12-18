import 'server-only';
import {
  deviceListResponse,
  deviceResponse,
  employeeResponse,
  nextEmployeeCodeResponse,
  supportPointResponse,
  syncBatchDetailResponse,
  syncBatchListResponse,
  type CreateEmployeeBody,
  type CreateSupportPointBody,
  type UpdateEmployeeBody,
  type UpdateSupportPointBody,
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
import { ApiError } from './api-error';
import { requireSessionToken } from './session';

/** Server-side base URL of the API (inside docker compose: http://api:4050). */
const API_URL = (process.env.API_URL ?? 'http://localhost:4050').replace(/\/+$/, '');

export { ApiError };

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

/** Authenticated mutation for Server Actions. An expired or invalid session goes back to /login. */
async function authedSend<S extends z.ZodTypeAny>(path: string, schema: S, method: string, body?: unknown) {
  const token = await requireSessionToken();
  try {
    return await request(path, schema, { method, body, token });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) redirect('/logout');
    throw err;
  }
}

const enc = encodeURIComponent;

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
  employees: (f: { supportPointId?: string; active?: 'true' | 'false'; q?: string } = {}) => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
    return authed(`/employees${qs ? `?${qs}` : ''}`, employeeListResponse);
  },
  nextEmployeeCode: () => authed('/employees/next-code', nextEmployeeCodeResponse),
  createEmployee: (body: CreateEmployeeBody) => authedSend('/employees', employeeResponse, 'POST', body),
  updateEmployee: (id: string, body: UpdateEmployeeBody) =>
    authedSend(`/employees/${enc(id)}`, employeeResponse, 'PATCH', body),
  createSupportPoint: (body: CreateSupportPointBody) =>
    authedSend('/support-points', supportPointResponse, 'POST', body),
  updateSupportPoint: (id: string, body: UpdateSupportPointBody) =>
    authedSend(`/support-points/${enc(id)}`, supportPointResponse, 'PATCH', body),
  revokeDevice: (id: string) => authedSend(`/devices/${enc(id)}/revoke`, deviceResponse, 'POST'),
  deviceSyncBatches: (id: string, before?: string) =>
    authed(`/devices/${enc(id)}/sync-batches${before ? `?before=${enc(before)}` : ''}`, syncBatchListResponse),
  syncBatch: (id: string) => authed(`/sync-batches/${enc(id)}`, syncBatchDetailResponse),
  devices: cache(() => authed('/devices', deviceListResponse)),
};
