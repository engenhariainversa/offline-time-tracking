import * as Crypto from 'expo-crypto';
import { useStore } from 'zustand';
import { useDeviceStore } from '@/features/device-setup/viewmodel/useDeviceStore';
import { useEmployeesStore } from '@/features/employees/viewmodel/useEmployeesStore';
import { syncStore } from '@/features/sync/viewmodel/useSyncStore';
import { timeEntries } from '@/features/time-entries/model/queue';
import { UNDO_WINDOW_MS } from '@/features/sync/viewmodel/createSyncStore';
import { createPunchStore, type PunchState } from './createPunchStore';

export const punchStore = createPunchStore({
  repo: timeEntries,
  getEmployees: () => useEmployeesStore.getState().employees,
  getAssignment: () => {
    const { deviceId, assignment } = useDeviceStore.getState();
    return deviceId && assignment ? { deviceId, supportPointId: assignment.supportPointId } : null;
  },
  onRecorded: () => {
    void syncStore.getState().refresh();
    // Upload once the undo window has passed (no-op while offline: the entry waits in SQLite).
    syncStore.getState().schedule(UNDO_WINDOW_MS + 500);
  },
  now: () => new Date(),
  uuid: Crypto.randomUUID,
});

export function usePunchStore<T>(selector: (s: PunchState) => T): T {
  return useStore(punchStore, selector);
}
