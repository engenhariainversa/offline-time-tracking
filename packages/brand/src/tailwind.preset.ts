import { colors, fonts, radii, toKebab, type Scheme } from './tokens';

/**
 * Tailwind v3 preset for NativeWind (apps/mobile). Colors are the SAME `--app-*` variables as the web, so
 * `bg-app-surface` on mobile and `bg-surface` on the web read the same token. The app's `ThemeProvider` injects
 * the values with `vars(themeVars(scheme))` (skill react-native-mobile-app).
 *
 *   // apps/mobile/tailwind.config.js
 *   module.exports = { presets: [require('nativewind/preset'), require('@repo/brand/tailwind-preset').default], ... }
 */
const appColors = Object.fromEntries(
  Object.keys(colors.light).map((key) => [`app-${toKebab(key)}`, `var(--app-${toKebab(key)})`]),
);

const brandPreset = {
  theme: {
    extend: {
      colors: appColors,
      fontFamily: {
        sans: [fonts.body.family],
        heading: [fonts.heading.family],
      },
      borderRadius: Object.fromEntries(Object.entries(radii).map(([k, v]) => [k, `${v}px`])),
    },
  },
};

export default brandPreset;

/** `{ '--app-bg': '<hex>', ... }` of the scheme, for NativeWind's `vars()`. */
export function themeVars(scheme: Scheme): Record<string, string> {
  return Object.fromEntries(Object.entries(colors[scheme]).map(([k, v]) => [`--app-${toKebab(k)}`, v]));
}
