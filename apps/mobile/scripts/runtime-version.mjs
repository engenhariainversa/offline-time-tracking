// Runtime version (fingerprint) of the app for one platform and profile, and the record of the runtime of the last
// store build, kept on the build machine (hulk) outside the repo.
//
// scripts/release.mjs writes the record after a store build; the OTA workflow (scripts/ota-gate.mjs) compares the
// current fingerprint against it and skips the publish when no store binary has the current runtime (a native
// change since the last store build: it needs a new store build, not an OTA).
//
// State folder: RELEASE_STATE_DIR, default ~/.local/state/<slug>. Not a secret; not in the repo either, because it
// describes what this machine shipped.
/* global process */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

/** The app's runtime version for `platform` with the env of a profile (the same command ota-publish.mjs runs). */
export function resolveRuntimeVersion(platform, profileEnv) {
  const r = spawnSync(
    'node',
    [
      require.resolve('expo-updates/bin/cli'),
      'runtimeversion:resolve',
      '--platform',
      platform,
      '--workflow',
      'managed',
    ],
    { cwd: root, encoding: 'utf8', env: { ...process.env, ...profileEnv, EXPO_NO_DOTENV: '1' } },
  );
  if (r.status !== 0) throw new Error(`could not resolve the ${platform} runtime version:\n${r.stderr}`);
  return JSON.parse(r.stdout).runtimeVersion;
}

export function stateDir(slug) {
  return resolve(process.env.RELEASE_STATE_DIR || join(homedir(), '.local', 'state', slug));
}

function recordFile(slug, profile, platform) {
  return join(stateDir(slug), `store-build-${profile}-${platform}.json`);
}

/** The last store build of `profile` for `platform` on this machine, or `undefined`. */
export function readStoreBuild(slug, profile, platform) {
  const file = recordFile(slug, profile, platform);
  if (!existsSync(file)) return undefined;
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** Records a store build: { runtimeVersion, version, buildNumber, commit, builtAt, uploaded }. */
export function writeStoreBuild(slug, profile, platform, record) {
  const file = recordFile(slug, profile, platform);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  return file;
}

function publishFile(slug, channel) {
  return join(stateDir(slug), `ota-publish-${channel}.json`);
}

/** The last OTA publish of `channel` from this machine ({ commit, publishedAt }), or `undefined`. */
export function readOtaPublish(slug, channel) {
  const file = publishFile(slug, channel);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
}

export function writeOtaPublish(slug, channel, record) {
  const file = publishFile(slug, channel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  return file;
}
