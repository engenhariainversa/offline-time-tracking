import * as SecureStore from 'expo-secure-store';

/**
 * Closed set of secrets kept in the Keychain/Keystore. Tokens never go to MMKV.
 * - device.token: long-lived token of this phone (issued when an admin assigns it to a support point).
 * The admin token is never persisted: it lives in memory only while the admin sets the phone up.
 */
export type VaultKey = 'device.token';

const KEYS: VaultKey[] = ['device.token'];

const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export const vault = {
  get: (key: VaultKey) => SecureStore.getItemAsync(key, opts),
  set: (key: VaultKey, value: string) => SecureStore.setItemAsync(key, value, opts),
  delete: (key: VaultKey) => SecureStore.deleteItemAsync(key, opts),
  clear: async () => {
    for (const k of KEYS) await SecureStore.deleteItemAsync(k, opts).catch(() => undefined);
  },
};

export type Vault = typeof vault;
