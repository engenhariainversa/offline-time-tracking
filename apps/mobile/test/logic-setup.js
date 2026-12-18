/* global jest */
// `logic` project: models, viewmodels and services run in plain Node. MVVM guard: none of them may
// import react-native or expo-router; native modules they touch become in-memory fakes.
jest.mock('react-native', () => {
  throw new Error('react-native must not be imported by models, viewmodels or services');
});
jest.mock('expo-router', () => {
  throw new Error('expo-router must not be imported by models, viewmodels or services');
});
jest.mock('react-native-mmkv', () => require('./fakes/mmkv'));
jest.mock('expo-secure-store', () => require('./fakes/secure-store'));
jest.mock('expo-device', () => ({ osName: 'iOS', modelName: 'Test', osVersion: '18.0' }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '0.1.0', nativeBuildVersion: '1' }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { scheme: 'ott' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => require('node:crypto').randomUUID() }));
jest.mock('expo-sqlite', () => {
  throw new Error('expo-sqlite is native: use the SqlDatabase port (test/node-sqlite-database.js) in logic tests');
});
