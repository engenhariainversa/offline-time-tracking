import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastTable } from './contrast';
import { renderThemeCss } from './render-css';
import brandPreset, { themeVars } from './tailwind.preset';
import { colors, defaultScheme, toKebab } from './tokens';

const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');

describe('CSS <-> TS parity', () => {
  it('theme.css is exactly what tokens.ts generates (run `pnpm --filter @repo/brand gen:css`)', () => {
    expect(css).toBe(renderThemeCss());
  });

  it('without the attribute the default (dark) applies; "system" only with an explicit data-theme', () => {
    expect(defaultScheme).toBe('dark');
    expect(css).toContain(`:root,\n[data-theme='dark'],\n[data-theme='system'] {\n  color-scheme: dark;`);
    expect(css).toContain(`[data-theme='light'] {\n  color-scheme: light;`);
    expect(css).toContain(
      `@media (prefers-color-scheme: light) {\n  [data-theme='system'] {\n    color-scheme: light;`,
    );
    // The old selector ("system" = no attribute) would make cookie-less HTML follow the OS instead of the default.
    expect(css).not.toContain(':not([data-theme])');
  });

  it('both schemes have the same set of tokens', () => {
    expect(Object.keys(colors.dark)).toEqual(Object.keys(colors.light));
  });

  it('every token has a Tailwind utility bound to its variable', () => {
    for (const key of Object.keys(colors.light)) {
      const k = toKebab(key);
      expect(css).toContain(`--color-${k}: var(--app-${k});`);
    }
  });

  it('the NativeWind preset exposes the same variables', () => {
    const preset = brandPreset.theme.extend.colors;
    for (const key of Object.keys(colors.light)) {
      expect(preset[`app-${toKebab(key)}`]).toBe(`var(--app-${toKebab(key)})`);
    }
    expect(Object.keys(themeVars('dark'))).toHaveLength(Object.keys(colors.dark).length);
  });

  it('tokens are #RRGGBB hex only (contrast and generated icons depend on it)', () => {
    for (const scheme of ['light', 'dark'] as const) {
      for (const value of Object.values(colors[scheme])) expect(value).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });
});

describe('WCAG AA contrast', () => {
  it.each(contrastTable().map((r) => [`${r.use} (${r.scheme})`, r] as const))('%s', (_, row) => {
    expect(row.ratio, `${row.fg} on ${row.bg}`).toBeGreaterThanOrEqual(row.min);
  });
});
