// HTTP client over a Transport. Every 2xx response is validated with the zod schema shared with
// the API (@repo/api-contract); anything off-contract becomes ApiError 502 BAD_RESPONSE.
// Tokens are passed per call: the admin token (memory) for setup routes, the device token (vault)
// for device routes.
import {
  assignDeviceResponse,
  deviceEmployeesResponse,
  loginResponse,
  supportPointListResponse,
  syncBatchResponse,
  type AssignDeviceBody,
  type LoginBody,
  type SyncBatchBody,
} from '@repo/api-contract';
import type { z } from 'zod';
import { ApiError } from './errors';
import type { Transport } from './transport';

export interface ApiClientOptions {
  transport: Transport;
  baseUrl: string;
  /** E.g. `ios/1.2.0+34`, sent as X-App-Version so the API can refuse outdated builds later. */
  appHeader: string;
}

type CallOptions = { body?: unknown; token?: string | null };

export function createApiClient(o: ApiClientOptions) {
  function decode<S extends z.ZodTypeAny>(text: string, schema: S): z.infer<S> {
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      throw new ApiError(502, 'BAD_RESPONSE', 'Unexpected response from the server.');
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new ApiError(502, 'BAD_RESPONSE', 'Unexpected response from the server.');
    return parsed.data;
  }

  async function call<S extends z.ZodTypeAny>(
    method: string,
    path: string,
    schema: S,
    opts: CallOptions = {},
  ): Promise<z.infer<S>> {
    const headers: Record<string, string> = { Accept: 'application/json', 'X-App-Version': o.appHeader };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

    let res;
    try {
      res = await o.transport.fetch({
        method,
        url: o.baseUrl + path,
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      });
    } catch {
      throw ApiError.network();
    }
    if (res.status >= 200 && res.status < 300) return decode(res.text, schema);
    throw ApiError.fromResponse(res.status, res.text);
  }

  // One method per API route. Views never call these: only viewmodels (stores) do.
  return {
    login: (body: LoginBody) => call('POST', '/auth/login', loginResponse, { body }),
    supportPoints: (adminToken: string) =>
      call('GET', '/support-points', supportPointListResponse, { token: adminToken }),
    assignDevice: (adminToken: string, body: AssignDeviceBody) =>
      call('POST', '/devices', assignDeviceResponse, { token: adminToken, body }),
    deviceEmployees: (deviceToken: string) =>
      call('GET', '/device/employees', deviceEmployeesResponse, { token: deviceToken }),
    /** Idempotent: resending the same batch id returns the stored result (`replayed: true`). */
    syncBatch: (deviceToken: string, body: SyncBatchBody) =>
      call('POST', '/device/sync-batches', syncBatchResponse, { token: deviceToken, body }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
