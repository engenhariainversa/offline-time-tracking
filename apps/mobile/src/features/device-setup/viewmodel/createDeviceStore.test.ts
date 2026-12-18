// `logic` project: plain Node, mock transport, fake MMKV and SecureStore (test/fakes). No react-native.
import { createApiClient } from '@/services/api/client';
import { createMockTransport } from '@/services/api/mock';
import { mmkv, mmkvStateStorage } from '@/services/storage';
import { vault } from '@/services/vault';
import { createEmployeesStore } from '@/features/employees/viewmodel/createEmployeesStore';
import { createAdminSessionStore } from '@/features/admin-session/viewmodel/createAdminSessionStore';
import { createDeviceStore } from './createDeviceStore';

function setup() {
  const transport = createMockTransport();
  const api = createApiClient({ transport, baseUrl: 'http://mock', appHeader: 'ios/0.1.0+1' });
  const admin = createAdminSessionStore({ api });
  const employees = createEmployeesStore({
    api,
    getDeviceToken: () => vault.get('device.token'),
    storage: mmkvStateStorage,
  });
  const device = createDeviceStore({
    api,
    vault,
    storage: mmkvStateStorage,
    onAssigned: () => employees.getState().download(),
  });
  return { transport, admin, device, employees };
}

async function signInAndAssign(s: ReturnType<typeof setup>, pointIndex = 0) {
  await s.admin.getState().login('admin@ott.local', 'admin123');
  const token = s.admin.getState().token!;
  await s.device.getState().loadSupportPoints(token);
  const point = s.device.getState().supportPoints[pointIndex]!;
  return s.device.getState().assign(token, point, 'Pixel 8');
}

beforeEach(async () => {
  mmkv.clearAll();
  await vault.clear();
});

test('a fresh phone boots unassigned', async () => {
  const { device } = setup();
  await device.getState().restore();
  expect(device.getState().status).toBe('unassigned');
});

test('wrong admin credentials show the API message', async () => {
  const { admin } = setup();
  await admin.getState().login('admin@ott.local', 'nope');
  expect(admin.getState()).toMatchObject({ token: null, error: 'Invalid email or password.' });
});

test('assigning stores the token in the vault and downloads the employees', async () => {
  const s = setup();
  expect(await signInAndAssign(s)).toBe(true);
  expect(s.device.getState()).toMatchObject({
    status: 'assigned',
    assignment: { supportPointName: 'North Base', deviceName: 'Pixel 8 · North Base' },
  });
  expect(await vault.get('device.token')).toMatch(/^mock-device:/);
  expect(s.employees.getState().employees.map((e) => e.name)).toEqual(['Ana Souza', 'Bruno Lima', 'Eduarda Alves']);
});

test('after a restart the assignment and employees come back from MMKV, even offline', async () => {
  const first = setup();
  await signInAndAssign(first);

  const second = setup(); // new stores over the same MMKV + vault = app restart
  second.transport.controls.offline = true;
  await second.device.getState().restore();
  expect(second.device.getState().status).toBe('assigned');
  expect(second.employees.getState().employees).toHaveLength(3);

  await second.employees.getState().download();
  expect(second.employees.getState()).toMatchObject({ error: 'No connection to the server.' });
  expect(second.employees.getState().employees).toHaveLength(3); // the offline copy survives a failed refresh
});

test('a revoked device goes back to setup and forgets the employees', async () => {
  const s = setup();
  await signInAndAssign(s);
  s.transport.controls.revokeDevices();
  await s.employees.getState().download();
  await Promise.resolve(); // the reset runs from the deviceRevoked signal
  expect(s.device.getState().status).toBe('unassigned');
  expect(s.employees.getState().employees).toEqual([]);
  expect(await vault.get('device.token')).toBeNull();
});

test('reassigning keeps the same device id', async () => {
  const s = setup();
  await signInAndAssign(s, 0);
  const id = s.device.getState().deviceId;
  await s.device.getState().reset();
  expect(s.device.getState().deviceId).toBe(id);
  await signInAndAssign(s, 1);
  expect(s.device.getState()).toMatchObject({ deviceId: id, assignment: { supportPointName: 'River Outpost' } });
  expect(s.employees.getState().employees.map((e) => e.name)).toEqual(['Ana Souza', 'Bruno Lima', 'Eduarda Alves']);
});
