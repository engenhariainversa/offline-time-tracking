// Publishes the current JS as an OTA update (iOS and Android) to one channel of the self-hosted OTA server
// (https://ota.engenhariainversa.com.br), with the SAME env as that profile's native build (scripts/profiles.mjs),
// so the bundle never picks up a local .env. Never EAS Update.
//
//   pnpm --filter mobile ota:publish staging -m "what changed"
//   pnpm --filter mobile ota:publish production                         # from a commit tagged vX.Y.Z
//   pnpm --filter mobile ota:publish production --from-main             # from the tip of origin/main (CI)
//   pnpm --filter mobile ota:publish production --rollout-percentage 20
//   pnpm --filter mobile ota:publish staging --dry-run                  # export + checks, nothing is uploaded
//
// Rules (README.md, "OTA updates"):
// - clean worktree: every update matches a commit;
// - production only from a commit tagged vX.Y.Z (hotfix: branch from the tag, fix, new patch tag) or, with
//   --from-main, from the commit at the tip of origin/main (the "Mobile OTA" workflow on every merge to main);
// - only JS goes over the air. A native change changes the fingerprint and the update simply does not reach older
//   builds: cut a store build;
// - one fixed machine publishes (the one that builds): the fingerprint computed here must match the build's.
//
// Publishing runs `eoas publish` (CLI of the expo-open-ota server, pinned in devDependencies).
// Token (a publishing API key of the app in the OTA panel): EOO_TOKEN, else the macOS Keychain item
// "offline-time-tracking-ota-token", else <RELEASE_CREDENTIALS_DIR or ~/.config/offline-time-tracking>/ota-token.
// The value is never printed.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertBundleApiUrl, clearMetroCache } from './bundle-env.mjs';
import { assertProfiles, profileEnv } from './profiles.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const USAGE =
  'usage: node scripts/ota-publish.mjs <staging|production> [-m "message"] [--rollout-percentage N] [--from-main] [--dry-run]';

function die(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

const [channel, ...rest] = process.argv.slice(2);
const env = profileEnv(channel);
if (!env?.OTA_CHANNEL) die(USAGE);
try {
  assertProfiles();
} catch (err) {
  die(err.message);
}

let dryRun = false;
let fromMain = false;
const extra = [];
for (let i = 0; i < rest.length; i++) {
  const arg = rest[i];
  if (arg === '-m' || arg === '--message') {
    if (!rest[i + 1]) die('-m needs a message');
    extra.push('--message', rest[++i]);
  } else if (arg === '--rollout-percentage') {
    const n = Number(rest[++i]);
    if (!Number.isInteger(n) || n < 1 || n > 99) die('--rollout-percentage goes from 1 to 99');
    extra.push('--rollout-percentage', String(n));
  } else if (arg === '--dry-run') {
    dryRun = true;
  } else if (arg === '--from-main') {
    fromMain = true;
  } else {
    die(`unknown argument: ${arg}\n${USAGE}`);
  }
}

// A dry run reports what a real publish would refuse, but goes on.
const refuse = dryRun ? (message) => console.warn(`warning (a real publish would stop here): ${message}`) : die;
const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });

// Clean worktree: the update must be reproducible from a commit.
const status = git('status', '--porcelain');
if (status.status !== 0) die('not a git repository');
if (status.stdout.trim()) refuse('dirty worktree: commit or discard the changes before publishing');

// Production comes from a named version (a vX.Y.Z tag) or, with --from-main, from what is on main right now: the
// "Mobile OTA" workflow publishes every eligible merge straight to production (Pedro, 2026-12-18).
if (channel === 'production') {
  const tags = git('tag', '--points-at', 'HEAD')
    .stdout.split('\n')
    .filter((t) => /^v\d+\.\d+\.\d+$/.test(t));
  if (tags.length) {
    console.log(`==> tag ${tags.join(', ')}`);
  } else if (fromMain) {
    const head = git('rev-parse', 'HEAD').stdout.trim();
    const fetched = git('fetch', '--quiet', 'origin', 'main').status === 0;
    const tip = fetched ? git('rev-parse', 'FETCH_HEAD').stdout.trim() : '';
    if (fetched && head === tip) console.log(`==> HEAD ${head.slice(0, 7)} is the tip of origin/main`);
    else
      refuse(`--from-main: HEAD is not the tip of origin/main${fetched ? ` (${tip.slice(0, 7)})` : ' (fetch failed)'}`);
  } else {
    refuse(
      'production OTA only goes out from a commit tagged vX.Y.Z or, with --from-main, from the tip of origin/main. ' +
        'Hotfix: `git switch -c hotfix/<x> vX.Y.Z`, fix, commit, `git tag vX.Y.(Z+1)` and publish from there ' +
        '(then bring the fix to main).',
    );
  }
}

const { expo } = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
const { otaMissing } = require(join(root, 'app.config.js'));
const missing = otaMissing(expo, root);
if (missing.length) die(`OTA config is missing: ${missing.join('; ')}`);

// Token: environment → Keychain → file outside the repo. A dry run looks it up too (and says where it came from,
// never the value) but does not need it.
const keychainItem = `${expo.slug}-ota-token`;
const tokenFile = join(
  resolve(process.env.RELEASE_CREDENTIALS_DIR || join(homedir(), '.config', expo.slug)),
  'ota-token',
);
let tokenSource = process.env.EOO_TOKEN ? 'EOO_TOKEN' : undefined;
if (!tokenSource && process.platform === 'darwin') {
  const r = spawnSync('security', ['find-generic-password', '-s', keychainItem, '-w'], { encoding: 'utf8' });
  if (r.status === 0 && r.stdout.trim()) {
    process.env.EOO_TOKEN = r.stdout.trim();
    tokenSource = `Keychain item "${keychainItem}"`;
  }
}
if (!tokenSource && existsSync(tokenFile)) {
  process.env.EOO_TOKEN = readFileSync(tokenFile, 'utf8').trim();
  if (process.env.EOO_TOKEN) tokenSource = tokenFile;
}
if (tokenSource) console.log(`==> publishing token: found (${tokenSource})`);
else refuse(`no publishing token: set EOO_TOKEN, the Keychain item "${keychainItem}" or ${tokenFile}`);

const runEnv = { ...process.env, ...env, EXPO_NO_DOTENV: '1', NODE_ENV: 'production' };
function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', env: runEnv });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const pkgName = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name;
// The app imports the workspace packages from dist/: a stale build would ship old code.
run('pnpm', ['-w', 'exec', 'turbo', 'run', 'build', `--filter=${pkgName}^...`]);
// Otherwise the export reuses transforms inlined with another profile's API URL.
clearMetroCache();

for (const platform of ['ios', 'android']) {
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
    { cwd: root, encoding: 'utf8', env: runEnv },
  );
  if (r.status !== 0) die(`could not resolve the ${platform} runtime version:\n${r.stderr}`);
  console.log(`==> ${platform} runtime version: ${JSON.parse(r.stdout).runtimeVersion}`);
}

if (dryRun) {
  // The same export `eoas publish` runs (into the same gitignored dist/), then the API URL check on each bundle.
  const outputDir = 'dist';
  run('pnpm', ['exec', 'expo', 'export', '--output-dir', outputDir]);
  const metadata = JSON.parse(readFileSync(join(root, outputDir, 'metadata.json'), 'utf8'));
  for (const platform of ['ios', 'android']) {
    const bundle = metadata.fileMetadata?.[platform]?.bundle;
    if (!bundle) die(`the export has no ${platform} bundle`);
    try {
      assertBundleApiUrl(readFileSync(join(root, outputDir, bundle)), channel, platform);
    } catch (err) {
      die(err.message);
    }
  }
  const assetsDir = join(root, outputDir, 'assets');
  const assets = existsSync(assetsDir) ? readdirSync(assetsDir).length : 0;
  console.log(`==> dry run OK: channel ${channel}, ${assets} assets in ${outputDir}/. Nothing was published.`);
  process.exit(0);
}

console.log(`==> publishing to channel ${channel} (API ${env.EXPO_PUBLIC_API_URL})`);
run('pnpm', [
  'exec',
  'eoas',
  'publish',
  '--branch',
  env.OTA_CHANNEL,
  '--platform',
  'all',
  '--nonInteractive',
  '--packageRunner',
  'pnpm exec',
  ...extra,
]);
console.log(`==> published: devices on channel ${channel} with the same runtime get it on their next cold start`);
