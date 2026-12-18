import { MMKV } from 'react-native-mmkv';
import type { StateStorage } from 'zustand/middleware';

// Non-sensitive persisted state (device assignment, downloaded employees). Secrets go to the vault (SecureStore).
export const mmkv = new MMKV({ id: 'ott' });

/** Phone-level preferences (theme): a separate instance, kept when the device is reset. */
export const deviceMmkv = new MMKV({ id: 'ott.device' });

function stateStorageFor(store: MMKV): StateStorage {
  return {
    getItem: (name) => store.getString(name) ?? null,
    setItem: (name, value) => {
      store.set(name, value);
    },
    removeItem: (name) => {
      store.delete(name);
    },
  };
}

/** zustand `persist` storage: `persist(..., { name, storage: createJSONStorage(() => mmkvStateStorage) })`. */
export const mmkvStateStorage: StateStorage = stateStorageFor(mmkv);

/** Same, for phone preferences (`deviceMmkv`): a device reset keeps them. */
export const deviceStateStorage: StateStorage = stateStorageFor(deviceMmkv);

/** Wipes every persisted store except phone preferences. */
export function resetPersistedStores(): void {
  mmkv.clearAll();
}
