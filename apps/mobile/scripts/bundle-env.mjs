// Keeps a bundle from leaving with another profile's env.
// Metro's transform cache (os.tmpdir()/metro-cache) does not key on EXPO_PUBLIC_* values: after a staging export, a
// production one reuses the transform of the file that reads the API URL and ships the staging URL. So every
// release/OTA starts from an empty cache, and every bundle is checked before it leaves the machine.
/* global console */
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { profiles } from './profiles.mjs';

/** Drops Metro's transform cache, so EXPO_PUBLIC_* values are inlined from this run's env. */
export function clearMetroCache() {
  for (const dir of ['metro-cache', 'haste-map-metro']) {
    rmSync(join(tmpdir(), dir), { recursive: true, force: true });
  }
}

/**
 * Throws unless `bundle` (Hermes bytecode or JS: string literals stay intact) holds this profile's API URL and no
 * other profile's.
 */
export function assertBundleApiUrl(bundle, profile, label) {
  const expected = profiles[profile].EXPO_PUBLIC_API_URL;
  const others = Object.entries(profiles)
    .filter(([name]) => name !== profile)
    .map(([, env]) => env.EXPO_PUBLIC_API_URL)
    .filter((url) => url && url !== expected && !expected.startsWith(url));
  const text = bundle.toString('latin1');
  const wrong = others.filter((url) => text.includes(url));
  if (!text.includes(expected) || wrong.length > 0) {
    throw new Error(
      `${label}: the bundle does not point at ${expected}` +
        (wrong.length ? ` (found ${wrong.join(', ')})` : '') +
        '. Nothing was published.',
    );
  }
  console.log(`${label}: bundle points at ${expected}`);
}
