// Which support point this phone belongs to. The assignment is persisted in MMKV and the device
// token in the vault, so the phone keeps working offline after setup, with no admin signed in.
import type { SupportPoint } from '@repo/api-contract';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { ApiClient } from '@/services/api/client';
import { errorMessage } from '@/services/api/errors';
import { deviceReset, deviceRevoked } from '@/services/signal';
import type { Vault } from '@/services/vault';
import { defaultDeviceName } from '../model/device-name';

export interface Assignment {
  supportPointId: string;
  supportPointName: string;
  deviceName: string;
  assignedAt: string;
}

export type DeviceStatus = 'booting' | 'unassigned' | 'assigned';

export interface DeviceState {
  status: DeviceStatus;
  /** Server id of this phone; kept across resets so a reassignment reuses the same device row. */
  deviceId: string | null;
  assignment: Assignment | null;
  supportPoints: SupportPoint[];
  loadingPoints: boolean;
  assigning: boolean;
  error: string | null;
  /** Boot: assigned only when both the persisted assignment and the vault token exist. */
  restore(): Promise<void>;
  loadSupportPoints(adminToken: string): Promise<void>;
  assign(adminToken: string, supportPoint: SupportPoint, model?: string | null): Promise<boolean>;
  /** Forget the support point (token, assignment and, via deviceReset, the downloaded employees). */
  reset(): Promise<void>;
}

export function createDeviceStore(deps: {
  api: Pick<ApiClient, 'supportPoints' | 'assignDevice'>;
  vault: Pick<Vault, 'get' | 'set' | 'delete'>;
  storage: StateStorage;
  /** Called after a successful assignment (downloads the employees). */
  onAssigned: () => Promise<void>;
}) {
  const store = create<DeviceState>()(
    persist(
      (set, get) => ({
        status: 'booting',
        deviceId: null,
        assignment: null,
        supportPoints: [],
        loadingPoints: false,
        assigning: false,
        error: null,

        async restore() {
          const token = await deps.vault.get('device.token');
          set({ status: token && get().assignment ? 'assigned' : 'unassigned' });
        },

        async loadSupportPoints(adminToken) {
          set({ loadingPoints: true, error: null });
          try {
            const res = await deps.api.supportPoints(adminToken);
            set({ supportPoints: res.supportPoints.filter((sp) => sp.active), loadingPoints: false });
          } catch (err) {
            set({ loadingPoints: false, error: errorMessage(err) });
          }
        },

        async assign(adminToken, supportPoint, model) {
          if (get().assigning) return false;
          set({ assigning: true, error: null });
          try {
            const res = await deps.api.assignDevice(adminToken, {
              deviceId: get().deviceId ?? undefined,
              name: defaultDeviceName(model, supportPoint.name),
              supportPointId: supportPoint.id,
            });
            await deps.vault.set('device.token', res.deviceToken);
            set({
              status: 'assigned',
              assigning: false,
              deviceId: res.device.id,
              assignment: {
                supportPointId: res.supportPoint.id,
                supportPointName: res.supportPoint.name,
                deviceName: res.device.name,
                assignedAt: res.device.assignedAt,
              },
            });
            await deps.onAssigned();
            return true;
          } catch (err) {
            set({ assigning: false, error: errorMessage(err) });
            return false;
          }
        },

        async reset() {
          await deps.vault.delete('device.token');
          set({ status: 'unassigned', assignment: null, supportPoints: [], error: null });
          deviceReset.emit();
        },
      }),
      {
        name: 'device',
        storage: createJSONStorage(() => deps.storage),
        partialize: (s) => ({ deviceId: s.deviceId, assignment: s.assignment }),
      },
    ),
  );

  deviceRevoked.subscribe(() => void store.getState().reset());
  return store;
}

export type DeviceStore = ReturnType<typeof createDeviceStore>;
