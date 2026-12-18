// Colors come from CSS variables (src/theme/tokens.ts) swapped by the ThemeProvider: `bg-app-bg`,
// `text-app-text` etc. work in light and dark without `dark:` all over the screens.
const keys = ['bg', 'surface', 'surface-raised', 'border', 'text', 'text-muted', 'primary', 'danger', 'success'];

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: { extend: { colors: Object.fromEntries(keys.map((k) => [`app-${k}`, `var(--app-${k})`])) } },
  plugins: [],
};
