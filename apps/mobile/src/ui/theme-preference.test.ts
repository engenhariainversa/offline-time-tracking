// `logic` project: plain Node, fake MMKV (test/fakes). No react-native.
import { deviceMmkv, resetPersistedStores } from '@/services/storage';
import { parseThemePreference, resolveScheme, useThemePreferenceStore } from './theme-preference';

test('dark is the default', () => {
  expect(useThemePreferenceStore.getState().preference).toBe('dark');
  expect(parseThemePreference(undefined)).toBe('dark');
  expect(parseThemePreference('sepia')).toBe('dark');
});

test('"system" follows the OS; without an answer, dark', () => {
  expect(resolveScheme('system', 'light')).toBe('light');
  expect(resolveScheme('system', 'dark')).toBe('dark');
  expect(resolveScheme('system', null)).toBe('dark');
  expect(resolveScheme('light', 'dark')).toBe('light');
  expect(resolveScheme('dark', 'light')).toBe('dark');
});

test('the choice lives in the phone MMKV and survives a reset', () => {
  useThemePreferenceStore.getState().setPreference('light');
  resetPersistedStores();
  expect(JSON.parse(deviceMmkv.getString('theme') ?? '{}').state.preference).toBe('light');
});
