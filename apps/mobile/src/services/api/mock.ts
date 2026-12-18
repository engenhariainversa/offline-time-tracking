// In-memory server answering the SAME contract (URLs, status codes, bodies) as the real API. Nobody
// outside this file can tell the difference: the same client runs on top. Used in the simulator
// without a backend and in every store/screen test. Credentials: admin@ott.local / admin123.
import type { AssignDeviceResponse, DeviceEmployeesResponse, Employee, SupportPoint } from '@repo/api-contract';
import type { Transport, TransportRequest, TransportResponse } from './transport';

const json = (status: number, body: unknown): TransportResponse => ({
  status,
  headers: { 'content-type': 'application/json' },
  text: JSON.stringify(body),
});

const COMPANY_ID = '0b9f5a3e-6d1c-4a43-9a51-1d5d1f3c0001';
const ADMIN = {
  id: '9a1e6f0c-3b7d-4e2a-8c55-0d4f2b9a0001',
  name: 'Administrator',
  email: 'admin@ott.local',
  companyId: COMPANY_ID,
};

const POINTS: Omit<SupportPoint, 'employeeCount'>[] = [
  {
    id: '5e1d7c2a-1b8f-4c55-8f0e-2a7a0b6c1001',
    companyId: COMPANY_ID,
    name: 'North Base',
    address: 'Highway BR-153, km 12',
    active: true,
  },
  {
    id: '5e1d7c2a-1b8f-4c55-8f0e-2a7a0b6c1002',
    companyId: COMPANY_ID,
    name: 'River Outpost',
    address: 'Riverside Road, 400',
    active: true,
  },
];

const EMPLOYEES: Employee[] = [
  {
    id: 'c3a1b2d4-0000-4000-8000-000000000001',
    supportPointId: POINTS[0]!.id,
    name: 'Ana Souza',
    registration: '1001',
    role: 'Supervisor',
    active: true,
  },
  {
    id: 'c3a1b2d4-0000-4000-8000-000000000002',
    supportPointId: POINTS[0]!.id,
    name: 'Bruno Lima',
    registration: '1002',
    role: 'Operator',
    active: true,
  },
  {
    id: 'c3a1b2d4-0000-4000-8000-000000000003',
    supportPointId: POINTS[1]!.id,
    name: 'Eduarda Alves',
    registration: '2001',
    role: 'Supervisor',
    active: true,
  },
];

export interface MockControls {
  /** Simulates the phone being offline: every request fails at the network level. */
  offline: boolean;
  /** Invalidates every device token issued so far (as a reassignment from another phone would). */
  revokeDevices(): void;
}

export function createMockTransport(): Transport & { controls: MockControls } {
  const ADMIN_TOKEN = 'mock-admin-token';
  let deviceVersion = 1;
  const devices = new Map<string, { supportPointId: string; name: string; assignedAt: string; version: number }>();
  let nextDevice = 1;

  const point = (id: string): SupportPoint | undefined => {
    const p = POINTS.find((sp) => sp.id === id);
    return p && { ...p, employeeCount: EMPLOYEES.filter((e) => e.supportPointId === id).length };
  };
  const isAdmin = (req: TransportRequest) => req.headers.Authorization === `Bearer ${ADMIN_TOKEN}`;
  const unauthorized = () => json(401, { code: 'UNAUTHORIZED', error: 'Authentication required.' });

  const routes: Record<string, (req: TransportRequest) => TransportResponse> = {
    'POST /auth/login': (req) => {
      const body = JSON.parse(req.body ?? '{}') as { email?: string; password?: string };
      if (body.email?.toLowerCase() !== ADMIN.email || body.password !== 'admin123') {
        return json(401, { code: 'INVALID_CREDENTIALS', error: 'Invalid email or password.' });
      }
      return json(200, { accessToken: ADMIN_TOKEN, expiresIn: 28800, admin: ADMIN });
    },
    'GET /support-points': (req) =>
      isAdmin(req) ? json(200, { supportPoints: POINTS.map((p) => point(p.id)) }) : unauthorized(),
    'POST /devices': (req) => {
      if (!isAdmin(req)) return unauthorized();
      const body = JSON.parse(req.body ?? '{}') as { deviceId?: string; name: string; supportPointId: string };
      const sp = point(body.supportPointId);
      if (!sp) return json(404, { code: 'NOT_FOUND', error: 'Support point not found.' });
      const id =
        body.deviceId && devices.has(body.deviceId)
          ? body.deviceId
          : `d0000000-0000-4000-8000-${String(nextDevice++).padStart(12, '0')}`;
      const assignedAt = new Date().toISOString();
      devices.set(id, { supportPointId: sp.id, name: body.name, assignedAt, version: deviceVersion });
      const res: AssignDeviceResponse = {
        device: { id, name: body.name, supportPointId: sp.id, assignedAt, lastSeenAt: null },
        supportPoint: sp,
        deviceToken: `mock-device:${id}:${deviceVersion}`,
      };
      return json(200, res);
    },
    'GET /device/employees': (req) => {
      const [, id, version] = (req.headers.Authorization ?? '').replace('Bearer ', '').split(':');
      const device = id ? devices.get(id) : undefined;
      if (!device || Number(version) !== deviceVersion) {
        return json(401, {
          code: 'DEVICE_REVOKED',
          error: 'This device is no longer assigned. Ask an admin to set it up again.',
        });
      }
      const res: DeviceEmployeesResponse = {
        supportPoint: point(device.supportPointId)!,
        employees: EMPLOYEES.filter((e) => e.supportPointId === device.supportPointId),
        generatedAt: new Date().toISOString(),
      };
      return json(200, res);
    },
  };

  const controls: MockControls = {
    offline: false,
    revokeDevices() {
      deviceVersion++;
    },
  };

  return {
    controls,
    async fetch(req) {
      if (controls.offline) throw new TypeError('Network request failed');
      const path = new URL(req.url).pathname;
      const handler = routes[`${req.method} ${path}`];
      return handler ? handler(req) : json(404, { code: 'NOT_FOUND', error: 'Route not found.' });
    },
  };
}
