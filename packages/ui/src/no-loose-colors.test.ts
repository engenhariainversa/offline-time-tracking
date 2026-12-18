import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Color starts in @repo/brand and nowhere else. This test scans apps/ and packages/ (except the brand) for loose
 * colors: hex, literal rgb()/hsl()/oklch() and raw Tailwind palette classes (`bg-blue-500`, `text-gray-600`,
 * `bg-white`). A loose color does not follow the theme, skips the checked contrast and is where the interface
 * starts to look patched.
 *
 * A legitimate exception (HTML email, next/og, which do not read CSS variables): import the hex from `@repo/brand`
 * (`colors.light.primary`). If it is still needed, mark the line with `// cor-ok: <reason>` (or `/* cor-ok: <reason> *\/`
 * in CSS). No reason, no exception.
 *
 * apps/mobile is skipped for now: it still has its own tokens file (apps/mobile/src/theme/tokens.ts) with the same
 * values; moving it to @repo/brand is its own change (docs/decisions/2026-12-18-admin-layout.md).
 */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SCAN = ['apps', 'packages'];
const SKIP_DIRS = new Set([
  'node_modules',
  '.next',
  'dist',
  'build',
  '.turbo',
  'coverage',
  'ios',
  'android',
  '.expo',
  'out',
]);
const SKIP_PATHS = ['packages/brand/', 'packages/ui/src/no-loose-colors.test.ts', 'apps/mobile/'];
const EXT = /\.(tsx?|jsx?|css|mdx)$/;

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const PREFIX =
  'bg|text|border|border-[trblxy]|ring|ring-offset|outline|fill|stroke|from|via|to|divide|shadow|decoration|accent|caret|placeholder';

const RULES: { name: string; re: RegExp }[] = [
  { name: 'hex', re: /(?<![\w&/-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/ },
  { name: 'color function', re: /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(\s*[\d.]/ },
  {
    name: 'raw Tailwind palette',
    re: new RegExp(`(?<![\\w-])(?:[a-z-]+:)*(?:${PREFIX})-(?:(?:${PALETTE})-\\d{2,3}|white|black)(?:/\\d+)?(?![\\w-])`),
  },
];

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (SKIP_DIRS.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : EXT.test(name) ? [path] : [];
  });
}

function findLooseColors(): string[] {
  const hits: string[] = [];
  for (const file of SCAN.flatMap((d) => walk(join(ROOT, d)))) {
    const rel = relative(ROOT, file).replaceAll('\\', '/');
    if (SKIP_PATHS.some((p) => rel.startsWith(p))) continue;
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (/cor-ok:\s*\S/.test(line)) return;
        for (const { name, re } of RULES) {
          const m = line.match(re);
          if (m) hits.push(`${rel}:${i + 1} ${name}: ${m[0].trim()}`);
        }
      });
  }
  return hits;
}

describe('colors only through @repo/brand', () => {
  it('no loose color in apps/ and packages/', () => {
    expect(findLooseColors(), 'use the semantic token (docs/brand.md) or create the token in the brand').toEqual([]);
  });
});
