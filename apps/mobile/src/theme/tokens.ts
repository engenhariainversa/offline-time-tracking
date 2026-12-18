export type SchemeName = 'light' | 'dark';

// App palette. A camelCase key becomes `--app-<kebab>`; the kebab keys must match `keys` in
// tailwind.config.js. Same values as the admin panel (apps/admin/src/app/globals.css).
export const tokens: Record<SchemeName, Record<string, string>> = {
  dark: {
    bg: '#0B0F19',
    surface: '#121828',
    surfaceRaised: '#1A2136',
    border: '#232B41',
    text: '#F3F4F6',
    textMuted: '#9CA3AF',
    primary: '#7C87F7',
    danger: '#F87171',
    success: '#4ADE80',
  },
  light: {
    bg: '#F7F8FC',
    surface: '#FFFFFF',
    surfaceRaised: '#EEF0F8',
    border: '#D9DDEA',
    text: '#0F1320',
    textMuted: '#5B6275',
    primary: '#5B63D3',
    danger: '#DC2626',
    success: '#15803D',
  },
};

export const cssVars = (scheme: SchemeName) =>
  Object.fromEntries(
    Object.entries(tokens[scheme]).map(([k, v]) => [`--app-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`, v]),
  );
