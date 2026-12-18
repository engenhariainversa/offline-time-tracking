/**
 * Theme preference: dark (default), light or system. It lives in a cookie the layout reads ON THE SERVER and
 * writes to <html data-theme>: the first HTML already has the right theme, no flash and no inline script.
 *
 * Dark is the product default: whoever never chose (no cookie) gets dark; light or "follow the OS" is picked in
 * the profile menu. The `:root` of theme.css is already dark, so even HTML without the attribute starts dark.
 *
 * Pitfall: "system" is a VALUE of the attribute (`data-theme="system"`), not its absence. Without the attribute
 * the default (dark) applies, not the OS. That is why `themeAttribute` never returns an empty value.
 *
 * Shared by both sides: constants and `parseTheme` on the server, `applyTheme` on the client. Saving is the app's
 * `setThemeAction` server action (app/theme-actions.ts).
 */
export const THEME_COOKIE = 'ott_theme';
/** In menu order: Dark, Light, System. */
export const THEMES = ['dark', 'light', 'system'] as const;
export type ThemePreference = (typeof THEMES)[number];

/** Same as `defaultScheme` in @repo/brand (that one goes to `:root`). Change both together. */
export const DEFAULT_THEME: ThemePreference = 'dark';

export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function parseTheme(value: string | null | undefined): ThemePreference {
  return (THEMES as readonly string[]).includes(value ?? '') ? (value as ThemePreference) : DEFAULT_THEME;
}

/** `data-theme` value on <html>: always present, "system" included (theme.css's media query decides). */
export function themeAttribute(theme: ThemePreference): ThemePreference {
  return theme;
}

/**
 * Applies right away, before the server action answers: the switch is instant even on a slow network. Also
 * updates the browser bar (`<meta name="theme-color">`) with the already-resolved `--app-bg` of the new theme;
 * in "system" it is the OS scheme right now (the next HTML has one per scheme again).
 */
export function applyTheme(theme: ThemePreference): void {
  const root = document.documentElement;
  root.dataset.theme = themeAttribute(theme);
  const bg = getComputedStyle(root).getPropertyValue('--app-bg').trim();
  if (!bg) return;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.content = bg;
    meta.removeAttribute('media');
  });
}
