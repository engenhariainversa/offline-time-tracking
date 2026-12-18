import { colors, type Scheme, type SchemeColors } from './tokens';

/** Relative luminance (WCAG 2.x) of a #RRGGBB hex. */
function luminance(hex: string): number {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(n.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Contrast ratio between two colors, from 1 to 21. */
export function contrast(fg: string, bg: string): number {
  const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (a! + 0.05) / (b! + 0.05);
}

type Key = keyof SchemeColors;

/**
 * Pairs the interface really uses. Text needs 4.5:1; non-text (input border, focus ring, lone icon) needs 3:1.
 * A new pair in the interface = a new line here.
 */
export const pairs: { use: string; fg: Key; bg: Key; min: 4.5 | 3 }[] = [
  { use: 'Text on background', fg: 'text', bg: 'bg', min: 4.5 },
  { use: 'Text on surface', fg: 'text', bg: 'surface', min: 4.5 },
  { use: 'Text on raised surface', fg: 'text', bg: 'surfaceRaised', min: 4.5 },
  { use: 'Muted text on background', fg: 'textMuted', bg: 'bg', min: 4.5 },
  { use: 'Muted text on surface', fg: 'textMuted', bg: 'surface', min: 4.5 },
  { use: 'Muted text on subtle', fg: 'textMuted', bg: 'subtle', min: 4.5 },
  { use: 'Primary button text', fg: 'onPrimary', bg: 'primary', min: 4.5 },
  { use: 'Primary button text (hover)', fg: 'onPrimary', bg: 'primaryHover', min: 4.5 },
  { use: 'Link on background', fg: 'primaryInk', bg: 'bg', min: 4.5 },
  { use: 'Link on surface', fg: 'primaryInk', bg: 'surface', min: 4.5 },
  { use: 'Brand text on primary-soft', fg: 'primaryInk', bg: 'primarySoft', min: 4.5 },
  { use: 'Success on surface', fg: 'success', bg: 'surface', min: 4.5 },
  { use: 'Success on success-soft', fg: 'success', bg: 'successSoft', min: 4.5 },
  { use: 'Warning on surface', fg: 'warning', bg: 'surface', min: 4.5 },
  { use: 'Warning on warning-soft', fg: 'warning', bg: 'warningSoft', min: 4.5 },
  { use: 'Error on surface', fg: 'danger', bg: 'surface', min: 4.5 },
  { use: 'Error on danger-soft', fg: 'danger', bg: 'dangerSoft', min: 4.5 },
  { use: 'Destructive button text', fg: 'onDanger', bg: 'danger', min: 4.5 },
  { use: 'Info on surface', fg: 'info', bg: 'surface', min: 4.5 },
  { use: 'Info on info-soft', fg: 'info', bg: 'infoSoft', min: 4.5 },
  { use: 'Input border on surface (non-text)', fg: 'borderStrong', bg: 'surface', min: 3 },
  { use: 'Focus ring on background (non-text)', fg: 'focus', bg: 'bg', min: 3 },
  { use: 'Focus ring on surface (non-text)', fg: 'focus', bg: 'surface', min: 3 },
];

export interface ContrastRow {
  use: string;
  scheme: Scheme;
  fg: string;
  bg: string;
  ratio: number;
  min: number;
  ok: boolean;
}

export function contrastTable(): ContrastRow[] {
  return (['light', 'dark'] as const).flatMap((scheme) =>
    pairs.map(({ use, fg, bg, min }) => {
      const ratio = contrast(colors[scheme][fg], colors[scheme][bg]);
      return { use, scheme, fg: colors[scheme][fg], bg: colors[scheme][bg], ratio, min, ok: ratio >= min };
    }),
  );
}

/** Markdown table for the contrast section of docs/brand.md. */
export function contrastMarkdown(): string {
  const head = '| Use | Scheme | Colors | Contrast | AA |\n|---|---|---|---|---|';
  const rows = contrastTable().map(
    (r) =>
      `| ${r.use} | ${r.scheme} | \`${r.fg}\` on \`${r.bg}\` | ${r.ratio.toFixed(1)}:1 | ${r.ok ? 'ok' : 'FAIL'} (min. ${r.min}) |`,
  );
  return [head, ...rows].join('\n');
}
