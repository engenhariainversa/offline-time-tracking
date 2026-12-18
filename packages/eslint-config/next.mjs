// ESLint flat config (ESLint 9) for the Next.js apps. Each app has a one-line eslint.config.mjs:
//   export { default } from '@repo/eslint-config/next';
// and declares `eslint` in its own devDependencies (strict pnpm: the binary must live in the app).
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'out/**', 'dist/**', 'next-env.d.ts']),
]);
