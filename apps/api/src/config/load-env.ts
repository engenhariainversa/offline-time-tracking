import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Outside production, read apps/api/.env and then the repo root .env (variables already set in the
 * environment always win). Production never reads files: docker compose injects the environment.
 */
export function loadDevEnv(): void {
  if (process.env.NODE_ENV === 'production') return;
  const appDir = join(__dirname, '..', '..');
  for (const file of [join(appDir, '.env'), join(appDir, '..', '..', '.env')]) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
}
