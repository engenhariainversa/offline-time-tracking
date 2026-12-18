import { colorScheme, vars } from 'nativewind';
import { useEffect, useMemo, type ReactNode } from 'react';
import { View, useColorScheme } from 'react-native';
import { cssVars, type SchemeName } from '@/theme/tokens';
import { resolveScheme, useThemePreferenceStore } from './theme-preference';

export { useThemePreference, type ThemePreference } from './theme-preference';

/** Effective scheme: the saved preference (dark by default); "system" follows the OS. */
export function useSchemeName(): SchemeName {
  const preference = useThemePreferenceStore((s) => s.preference);
  return resolveScheme(preference, useColorScheme());
}

/** Injects the theme CSS variables: `bg-app-bg` etc. change color without `dark:` in the screens. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const preference = useThemePreferenceStore((s) => s.preference);
  const scheme = useSchemeName();
  const style = useMemo(() => vars(cssVars(scheme)), [scheme]);
  useEffect(() => {
    // The PREFERENCE, not the resolved scheme: `colorScheme.set` calls `Appearance.setColorScheme`,
    // which overrides `useColorScheme()`. Passing 'dark'/'light' pins the app; only 'system'
    // releases the override and hands `useColorScheme()` back to the OS.
    colorScheme.set(preference);
  }, [preference]);
  return (
    <View style={style} className="flex-1 bg-app-bg">
      {children}
    </View>
  );
}
