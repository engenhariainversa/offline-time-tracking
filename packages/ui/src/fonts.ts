import localFont from 'next/font/local';

/**
 * Brand fonts served by the app itself (next/font/local): no third-party request at runtime and no network
 * dependency in `next build` (`next/font/google` downloads at build time and breaks Docker/CI builds when the
 * network fails).
 *
 * The woff2 files in packages/ui/assets/fonts/ are the latin subset with a variable weight axis, taken from the
 * Fontsource packages of two SIL OFL 1.1 families (licenses next to the files):
 * - body: Instrument Sans (@fontsource-variable/instrument-sans, instrument-sans-latin-wght-normal.woff2)
 * - heading: Bricolage Grotesque (@fontsource-variable/bricolage-grotesque, ...-latin-wght-normal.woff2)
 *
 * Each app puts `fontClassName` on <html>; theme.css reads `--font-face-body` and `--font-face-heading`.
 */
export const bodyFont = localFont({
  src: '../assets/fonts/body-latin-wght.woff2',
  weight: '400 700',
  variable: '--font-face-body',
  display: 'swap',
});

export const headingFont = localFont({
  src: '../assets/fonts/heading-latin-wght.woff2',
  weight: '200 800',
  variable: '--font-face-heading',
  display: 'swap',
});

export const fontClassName = `${bodyFont.variable} ${headingFont.variable}`;
