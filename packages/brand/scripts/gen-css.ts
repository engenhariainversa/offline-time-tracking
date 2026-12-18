// Rewrites src/theme.css from src/tokens.ts: `pnpm --filter @repo/brand gen:css` (runs with tsx).
// Contrast table: `pnpm --filter @repo/brand contrast` prints the AA table for docs/brand.md.
import { writeFileSync } from 'node:fs';
import { renderThemeCss } from '../src/render-css';

const out = new URL('../src/theme.css', import.meta.url);
writeFileSync(out, renderThemeCss());
console.log(`theme.css written to ${out.pathname}`);
