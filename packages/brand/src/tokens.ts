/**
 * Single source of the brand. Everything with a color, font or radius starts here:
 * - `theme.css` (web, Tailwind v4) is GENERATED from this file (`pnpm --filter @repo/brand gen:css`);
 * - `tailwind.preset.ts` (mobile, NativeWind) and `themeVars()` read from here;
 * - `contrast.ts` checks the AA pairs with these values.
 *
 * Names are semantic: a screen asks for "muted text", never "gray 500". A new color goes here, in BOTH schemes,
 * and nowhere else (docs/brand.md). Values keep the OTT palette the admin and the mobile app already used
 * (indigo primary on a blue-black background).
 */

export type Scheme = 'light' | 'dark';

/** Semantic tokens. camelCase key; becomes `--app-<kebab>` in CSS and `app-<kebab>` in NativeWind. */
export interface SchemeColors {
  /** page background */
  bg: string;
  /** cards, panels, inputs */
  surface: string;
  /** menus, dialogs, popovers */
  surfaceRaised: string;
  /** quiet area: item hover, table stripe, code background */
  subtle: string;
  /** default dividers and borders (hairline) */
  border: string;
  /** input and secondary button border (3:1 against the surface, WCAG 1.4.11) */
  borderStrong: string;
  text: string;
  textMuted: string;
  /** text on the color opposite to the scheme */
  textInverse: string;
  /** primary button fill: the only accent color, used only for actions */
  primary: string;
  primaryHover: string;
  /** text and icon on `primary` */
  onPrimary: string;
  /** the brand color used as text (links, active icon) */
  primaryInk: string;
  /** soft background of a selected item */
  primarySoft: string;
  /** focus ring */
  focus: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  /** red: only errors and destructive actions */
  danger: string;
  dangerSoft: string;
  onDanger: string;
  info: string;
  infoSoft: string;
}

export const colors: Record<Scheme, SchemeColors> = {
  light: {
    bg: '#F7F8FC',
    surface: '#FFFFFF',
    surfaceRaised: '#FFFFFF',
    subtle: '#EEF0F8',
    border: '#D9DDEA',
    borderStrong: '#858CA3',
    text: '#0F1320',
    textMuted: '#5B6275',
    textInverse: '#F3F4F6',
    primary: '#5B63D3',
    primaryHover: '#4A52C0',
    onPrimary: '#FFFFFF',
    primaryInk: '#454DB8',
    primarySoft: '#ECEEFC',
    focus: '#5B63D3',
    success: '#137A3A',
    successSoft: '#E3F5E9',
    warning: '#8A5A00',
    warningSoft: '#FFF1D6',
    danger: '#C62828',
    dangerSoft: '#FDE4E4',
    onDanger: '#FFFFFF',
    info: '#0B6E80',
    infoSoft: '#DDF4F8',
  },
  dark: {
    bg: '#0B0F19',
    surface: '#121828',
    surfaceRaised: '#1A2136',
    subtle: '#20283F',
    border: '#232B41',
    borderStrong: '#6B7590',
    text: '#F3F4F6',
    textMuted: '#9CA3AF',
    textInverse: '#0B0F19',
    primary: '#7C87F7',
    primaryHover: '#959EF9',
    onPrimary: '#0B0F19',
    primaryInk: '#A5ADFA',
    primarySoft: '#1C2245',
    focus: '#7C87F7',
    success: '#4ADE80',
    successSoft: '#0F2A1C',
    warning: '#FBBF24',
    warningSoft: '#2E2410',
    danger: '#F87171',
    dangerSoft: '#3A1619',
    onDanger: '#0B0F19',
    info: '#38BDF8',
    infoSoft: '#0C2533',
  },
};

/**
 * Scheme for whoever never chose one: dark, the product default (admin, m. and mobile start dark); light or
 * "follow the system" are picked in the profile menu. It goes to the `:root` of theme.css, so HTML without a
 * cookie and without `data-theme` already renders in this scheme.
 */
export const defaultScheme: Scheme = 'dark';

/**
 * Families. On the web the font comes from `next/font/local` (`@repo/ui/fonts`), which publishes
 * `--font-face-body` and `--font-face-heading`; the family name here is the mobile one (expo-font) and the fallback.
 */
export const fonts = {
  body: { family: 'Instrument Sans', cssVar: '--font-face-body', fallback: ['system-ui', 'sans-serif'] },
  heading: { family: 'Bricolage Grotesque', cssVar: '--font-face-heading', fallback: ['system-ui', 'sans-serif'] },
  mono: { family: 'ui-monospace', cssVar: null, fallback: ['SFMono-Regular', 'Menlo', 'Consolas', 'monospace'] },
} as const;

/** Radii in px. Few, each with a role: the interface stays consistent without anyone picking numbers. */
export const radii = { sm: 4, md: 6, lg: 8, xl: 12 } as const;

/** Spacing scale is Tailwind's (base 4). Minimum touch target: */
export const touchTarget = 44;

export const toKebab = (key: string) => key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
