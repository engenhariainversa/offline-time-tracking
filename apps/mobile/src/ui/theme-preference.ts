import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { deviceStateStorage } from '@/services/storage';
import type { SchemeName } from '@/theme/tokens';

/**
 * App theme preference: dark (default), light or system. Dark is the product default, like the web
 * admin. Persisted in the phone MMKV: MMKV is synchronous, so the store is hydrated at creation and the
 * first frame already uses the right theme. No React Native here: this logic runs in the `logic` project.
 */
export const THEME_PREFERENCES = ['dark', 'light', 'system'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'dark';

export function parseThemePreference(value: unknown): ThemePreference {
  return (THEME_PREFERENCES as readonly unknown[]).includes(value)
    ? (value as ThemePreference)
    : DEFAULT_THEME_PREFERENCE;
}

/** Effective scheme. `system` comes from `useColorScheme()`; without an OS answer, the default (dark). */
export function resolveScheme(preference: ThemePreference, system: string | null | undefined): SchemeName {
  if (preference !== 'system') return preference;
  return system === 'light' ? 'light' : 'dark';
}

interface ThemePreferenceState {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

export const useThemePreferenceStore = create<ThemePreferenceState>()(
  persist(
    (set) => ({
      preference: DEFAULT_THEME_PREFERENCE,
      setPreference: (preference) => set({ preference: parseThemePreference(preference) }),
    }),
    {
      name: 'theme',
      storage: createJSONStorage(() => deviceStateStorage),
      partialize: (s) => ({ preference: s.preference }),
      // A value written by another app version (or corrupted) falls back to the default instead of crashing.
      merge: (persisted, current) => ({
        ...current,
        preference: parseThemePreference((persisted as { preference?: unknown } | undefined)?.preference),
      }),
    },
  ),
);

/** For a settings screen: `const { preference, setPreference } = useThemePreference();` */
export function useThemePreference(): ThemePreferenceState {
  const preference = useThemePreferenceStore((s) => s.preference);
  const setPreference = useThemePreferenceStore((s) => s.setPreference);
  return { preference, setPreference };
}
