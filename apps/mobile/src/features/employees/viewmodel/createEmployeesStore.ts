// Employees of this phone's support point, downloaded with the device token and persisted in MMKV.
// Offline-first: the list on screen always comes from MMKV; a download only replaces it when the
// server answers. A failed download keeps the last list and shows the error.
import type { Employee } from '@repo/api-contract';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { ApiClient } from '@/services/api/client';
import { ApiError, errorMessage } from '@/services/api/errors';
import { deviceReset, deviceRevoked } from '@/services/signal';

export interface EmployeesState {
  employees: Employee[];
  /** Server time of the snapshot on the phone (null = never downloaded). */
  downloadedAt: string | null;
  downloading: boolean;
  error: string | null;
  download(): Promise<void>;
  clear(): void;
}

export function createEmployeesStore(deps: {
  api: Pick<ApiClient, 'deviceEmployees'>;
  getDeviceToken: () => Promise<string | null>;
  storage: StateStorage;
}) {
  // Responses that arrive after a reset (or after a newer download started) are discarded.
  let generation = 0;

  const store = create<EmployeesState>()(
    persist(
      (set) => ({
        employees: [],
        downloadedAt: null,
        downloading: false,
        error: null,

        async download() {
          const mine = ++generation;
          set({ downloading: true, error: null });
          try {
            const token = await deps.getDeviceToken();
            if (!token) throw new ApiError(401, 'DEVICE_REVOKED', 'This phone is not assigned to a support point.');
            const res = await deps.api.deviceEmployees(token);
            if (mine !== generation) return;
            set({ employees: res.employees, downloadedAt: res.generatedAt, downloading: false });
          } catch (err) {
            if (mine !== generation) return;
            set({ downloading: false, error: errorMessage(err) });
            // The API no longer accepts this phone: the device store goes back to setup.
            if (err instanceof ApiError && err.code === 'DEVICE_REVOKED') deviceRevoked.emit();
          }
        },

        clear() {
          generation++;
          set({ employees: [], downloadedAt: null, downloading: false, error: null });
        },
      }),
      {
        name: 'employees',
        storage: createJSONStorage(() => deps.storage),
        partialize: (s) => ({ employees: s.employees, downloadedAt: s.downloadedAt }),
      },
    ),
  );

  deviceReset.subscribe(() => store.getState().clear());
  return store;
}

export type EmployeesStore = ReturnType<typeof createEmployeesStore>;
