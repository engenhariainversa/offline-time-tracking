/* global jest */
// `ui` project: screens under jest-expo. Native modules touched on import become fakes here, so each
// test only mocks what it is about.
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  return {
    ...require('react-native-safe-area-context/jest/mock'),
    initialWindowMetrics: { insets, frame },
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => frame,
    SafeAreaProvider: ({ children }) => children,
    SafeAreaView: View,
  };
});
jest.mock('react-native-mmkv', () => require('./fakes/mmkv'));
jest.mock('expo-secure-store', () => require('./fakes/secure-store'));
jest.mock('expo-device', () => ({ osName: 'iOS', modelName: 'Test', osVersion: '18.0' }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '0.1.0', nativeBuildVersion: '1' }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { scheme: 'ott' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => require('node:crypto').randomUUID() }));
// SQLite is native: screens get a migrated in-memory node:sqlite database behind the same port.
jest.mock('@/services/database', () => {
  const { openNodeDatabase } = require('./node-sqlite-database');
  const { migrate } = require('../src/services/database/migrate');
  let opening = null;
  return {
    getDatabase: () => {
      opening ??= (async () => {
        const db = openNodeDatabase();
        await migrate(db);
        return db;
      })();
      return opening;
    },
  };
});
