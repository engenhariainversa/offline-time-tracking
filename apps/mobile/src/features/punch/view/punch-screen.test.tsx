// `ui` project: the keypad over the real stores and an in-memory SQLite (test/ui-setup.js).
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useDeviceStore } from '@/features/device-setup/viewmodel/useDeviceStore';
import { useEmployeesStore } from '@/features/employees/viewmodel/useEmployeesStore';
import { syncStore } from '@/features/sync/viewmodel/useSyncStore';
import { PunchScreen } from './punch-screen';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));
jest.mock('@/features/sync/viewmodel/useSyncStore', () => ({
  ...jest.requireActual('@/features/sync/viewmodel/useSyncStore'),
  startSync: () => undefined,
}));

beforeAll(() => {
  useDeviceStore.setState({
    status: 'assigned',
    deviceId: 'd0000000-0000-4000-8000-000000000001',
    assignment: {
      supportPointId: '5e1d7c2a-1b8f-4c55-8f0e-2a7a0b6c1001',
      supportPointName: 'North Base',
      deviceName: 'Phone',
      assignedAt: '2026-12-18T10:00:00.000Z',
    },
  });
  useEmployeesStore.setState({
    employees: [
      {
        id: 'c3a1b2d4-0000-4000-8000-000000000001',
        supportPointId: '5e1d7c2a-1b8f-4c55-8f0e-2a7a0b6c1001',
        name: 'Ana Souza',
        code: 1001,
        registration: '1001',
        role: null,
        active: true,
      },
    ],
  });
});

const type = async (code: string) => {
  for (const d of code) await fireEvent.press(screen.getByRole('button', { name: d }));
};

test('a known code shows the name and records the entry offline', async () => {
  await render(<PunchScreen />);
  await type('1001');
  expect(screen.getByText('Ana Souza')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Punch' }));
  expect(await screen.findByText(/Recorded/)).toBeTruthy();
  await waitFor(() => expect(syncStore.getState().counts.pending).toBe(1));
});

test('an unknown code is rejected', async () => {
  await render(<PunchScreen />);
  await type('7');
  expect(screen.getByText('No employee with this code')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Punch' }));
  expect(await screen.findByText('Unknown code 7')).toBeTruthy();
});
