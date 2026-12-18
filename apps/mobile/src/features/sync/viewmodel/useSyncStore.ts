import * as Crypto from 'expo-crypto';
import { useStore } from 'zustand';
import { useEmployeesStore } from '@/features/employees/viewmodel/useEmployeesStore';
import { timeEntries } from '@/features/time-entries/model/queue';
import { api } from '@/services/api';
import { appForeground } from '@/services/signal';
import { vault } from '@/services/vault';
import { createSyncStore, PERIODIC_MS, type SyncState } from './createSyncStore';

const EMPLOYEES_REFRESH_MS = 5 * 60_000;
let lastEmployeesRefreshMs = 0;
const refreshEmployees = () => {
  if (Date.now() - lastEmployeesRefreshMs < EMPLOYEES_REFRESH_MS) return;
  lastEmployeesRefreshMs = Date.now();
  void useEmployeesStore.getState().download();
};

export const syncStore = createSyncStore({
  repo: timeEntries,
  api,
  getDeviceToken: () => vault.get('device.token'),
  now: Date.now,
  uuid: Crypto.randomUUID,
  timers: { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) },
  onSynced: refreshEmployees,
});

let started = false;
/** Starts the automatic syncs once: on foreground (the view turns AppState into a signal) and periodically. */
export function startSync() {
  if (started) return;
  started = true;
  appForeground.subscribe(() => {
    void syncStore.getState().flush({ force: true });
    refreshEmployees();
  });
  setInterval(() => void syncStore.getState().flush(), PERIODIC_MS);
  void syncStore.getState().refresh();
  void syncStore.getState().flush({ force: true });
  // Employees saved by an older build have no `code`: refresh once at start (no-op offline).
  refreshEmployees();
}

export function useSyncStore<T>(selector: (s: SyncState) => T): T {
  return useStore(syncStore, selector);
}
