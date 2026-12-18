// Store build on this machine (the hulk Mac), never EAS.
//
//   pnpm --filter mobile release:ios staging                 # archive + upload to App Store Connect (TestFlight)
//   pnpm --filter mobile release:ios production --no-upload  # IPA in build/ only
//   pnpm --filter mobile release:android staging             # signed APK + AAB in build/ (uploads: distribute.mjs)
//
// Both platforms: workspace packages rebuilt, `expo prebuild --clean` with the profile env (scripts/profiles.mjs,
// EXPO_NO_DOTENV=1), an empty Metro cache, and the bundle inside the binary checked (this profile's API URL, and only
// it) before anything is sent.
// - ios: xcodebuild archive + App Store export with automatic signing, authenticated by the App Store Connect API key
//   (no Apple ID signed in to Xcode). Without --no-upload, the export itself uploads to App Store Connect
//   (destination=upload) and the build shows up in TestFlight after processing.
// - android: APK (Firebase App Distribution) + AAB (Google Play), signed through Gradle's android.injected.signing.*
//   properties so the generated build.gradle stays untouched. The keystore lives outside the repo; its password
//   comes from the environment or the macOS Keychain.
// After a successful build it records the build's runtime version (scripts/runtime-version.mjs): the OTA workflow
// only publishes to a runtime some store build has.
//
// Credentials: RELEASE_CREDENTIALS_DIR (default ~/.config/offline-time-tracking), never inside the repo.
//   release.env   ASC_KEY_ID, ASC_ISSUER_ID, [ASC_KEY_PATH], [APPLE_TEAM_ID], [ANDROID_KEYSTORE], [ANDROID_KEY_ALIAS]
//   AuthKey_<ASC_KEY_ID>.p8   App Store Connect API key (or ASC_KEY_PATH)
//   android/upload.jks        upload keystore (or ANDROID_KEYSTORE)
//   keystore password: ANDROID_KEYSTORE_PASSWORD or the Keychain item "offline-time-tracking-android-keystore"
// Environment variables win over release.env. No value is printed.
//
// version / ios.buildNumber / android.versionCode do NOT go up on their own: raise them in app.json above the last
// one sent (in a PR) before each store build. The script refuses to run without them.
/* global process, console */
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertBundleApiUrl, clearMetroCache } from './bundle-env.mjs';
import { assertProfiles, profileEnv } from './profiles.mjs';
import { resolveRuntimeVersion, writeStoreBuild } from './runtime-version.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

function die(message) {
  console.error(`\nerror: ${message}`);
  process.exit(1);
}

const [platform, profile, ...flags] = process.argv.slice(2);
const env = profileEnv(profile);
if (!['ios', 'android'].includes(platform) || !env) {
  die('usage: node scripts/release.mjs <ios|android> <staging|production> [--no-upload]');
}
const unknown = flags.filter((f) => f !== '--no-upload');
if (unknown.length) die(`unknown argument: ${unknown.join(' ')}`);
const upload = !flags.includes('--no-upload');
try {
  assertProfiles();
} catch (err) {
  die(err.message);
}

// --- version ---------------------------------------------------------------------------------------------------
const { expo } = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
const buildNumber = String((platform === 'ios' ? expo.ios?.buildNumber : expo.android?.versionCode) ?? '');
if (!expo.version || !buildNumber) {
  die(
    `app.json has no ${platform === 'ios' ? 'ios.buildNumber' : 'android.versionCode'} (or no version): set it ` +
      `above the last build in ${platform === 'ios' ? 'App Store Connect' : 'the Play Console'} (it is not automatic).`,
  );
}

// --- OTA config before the first build ---------------------------------------------------------------------------
// A binary without the OTA URL/certificate never receives an update; fixing that takes a new store version.
const { otaMissing } = require(join(root, 'app.config.js'));
const missingOta = otaMissing(expo, root);
if (missingOta.length) die(`the OTA config is missing: ${missingOta.join('; ')} (README.md, "OTA updates")`);

// --- credentials outside the repo ---------------------------------------------------------------------------------
const repoRoot = gitRoot();
const credDir = resolve(process.env.RELEASE_CREDENTIALS_DIR || join(homedir(), '.config', expo.slug));
if (credDir.startsWith(repoRoot + '/')) die(`credentials cannot live inside the repository (${credDir})`);
const fileEnv = readEnvFile(join(credDir, 'release.env'));
const cfg = (key, fallback) => process.env[key] || fileEnv[key] || fallback;

// --- one platform at a time ----------------------------------------------------------------------------------------
// Both builds share Metro's cache (cleared here) and the whole machine; in parallel one ruins the other.
const lock = join(tmpdir(), `${expo.slug}-release.lock`);
try {
  mkdirSync(lock);
} catch {
  die(`another release is running (${lock}); if none is, delete that folder`);
}
process.on('exit', () => rmSync(lock, { recursive: true, force: true }));

const childEnv = { ...process.env, ...env, EXPO_NO_DOTENV: '1', NODE_ENV: 'production', CI: '1' };
function run(cmd, args, cwd = root) {
  console.log(`\n$ ${cmd} ${args.map((a) => (/password/i.test(a) ? a.replace(/=.*/, '=•••') : a)).join(' ')}`);
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', env: childEnv });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const out = join(root, 'build');
mkdirSync(out, { recursive: true });
const tag = `${expo.version}-${buildNumber}-${profile}`;
const pkgName = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name;
console.log(
  `==> ${platform} ${profile}: ${expo.version} (${buildNumber}), API ${env.EXPO_PUBLIC_API_URL}, channel ${env.OTA_CHANNEL}`,
);

// The app imports the workspace packages from dist/: a stale build would ship old code.
run('pnpm', ['-w', 'exec', 'turbo', 'run', 'build', `--filter=${pkgName}^...`]);
const runtimeVersion = resolveRuntimeVersion(platform, env);
console.log(`==> runtime version: ${runtimeVersion}`);
run('pnpm', ['exec', 'expo', 'prebuild', '--platform', platform, '--clean']);
clearMetroCache();

function checkBundle(buffer, label) {
  try {
    assertBundleApiUrl(buffer, profile, label);
  } catch (err) {
    die(err.message);
  }
}

if (platform === 'android') buildAndroid();
else buildIos();

const record = writeStoreBuild(expo.slug, profile, platform, {
  runtimeVersion,
  version: expo.version,
  buildNumber,
  commit: gitHead(),
  builtAt: new Date().toISOString(),
  uploaded: platform === 'ios' ? upload : false,
});
console.log(`==> recorded the store build runtime in ${record}`);

// -----------------------------------------------------------------------------------------------------------------
function buildAndroid() {
  const keystore = resolve(cfg('ANDROID_KEYSTORE', join(credDir, 'android', 'upload.jks')));
  const alias = cfg('ANDROID_KEY_ALIAS', 'upload');
  if (!existsSync(keystore)) die(`keystore not found at ${keystore} (README.md, "Store builds")`);
  if (keystore.startsWith(repoRoot + '/')) die('the keystore cannot live inside the repository');
  let password = process.env.ANDROID_KEYSTORE_PASSWORD;
  if (!password && process.platform === 'darwin') {
    const r = spawnSync('security', ['find-generic-password', '-s', `${expo.slug}-android-keystore`, '-w'], {
      encoding: 'utf8',
    });
    if (r.status === 0) password = r.stdout.trim();
  }
  if (!password) {
    die(`no keystore password: ANDROID_KEYSTORE_PASSWORD or the Keychain item "${expo.slug}-android-keystore"`);
  }
  if (!process.env.ANDROID_HOME) die('set ANDROID_HOME (Android SDK)');

  // Gradle's default daemon limit (2 GB) runs out during the release lint.
  run(
    './gradlew',
    [
      'assembleRelease',
      'bundleRelease',
      '--console=plain',
      '-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g',
      `-Pandroid.injected.signing.store.file=${keystore}`,
      `-Pandroid.injected.signing.store.password=${password}`,
      `-Pandroid.injected.signing.key.alias=${alias}`,
      `-Pandroid.injected.signing.key.password=${password}`,
    ],
    join(root, 'android'),
  );
  const apkSrc = join(root, 'android/app/build/outputs/apk/release/app-release.apk');
  const aabSrc = join(root, 'android/app/build/outputs/bundle/release/app-release.aab');
  checkBundle(unzipEntry(apkSrc, 'assets/index.android.bundle'), 'APK');
  checkBundle(unzipEntry(aabSrc, 'base/assets/index.android.bundle'), 'AAB');
  const apk = join(out, `${expo.slug}-${tag}.apk`);
  const aab = join(out, `${expo.slug}-${tag}.aab`);
  copyFileSync(apkSrc, apk);
  copyFileSync(aabSrc, aab);
  console.log(`\nAPK: ${apk}\nAAB: ${aab}`);
  console.log(
    '\nTesters: node scripts/distribute.mjs firebase <apk>; Google Play: node scripts/distribute.mjs play <aab> ' +
      '(the very first AAB goes by hand through the Play Console).',
  );
}

function buildIos() {
  const keyId = cfg('ASC_KEY_ID');
  const issuerId = cfg('ASC_ISSUER_ID');
  const keyPath = resolve(cfg('ASC_KEY_PATH', join(credDir, `AuthKey_${keyId}.p8`)));
  const teamId = cfg('APPLE_TEAM_ID', expo.ios?.appleTeamId);
  if (!keyId || !issuerId || !existsSync(keyPath)) {
    die(`set ASC_KEY_ID and ASC_ISSUER_ID (App Store Connect API key) and keep the .p8 at ${keyPath}`);
  }
  if (keyPath.startsWith(repoRoot + '/')) die('the App Store Connect key cannot live inside the repository');
  if (!teamId) die('set ios.appleTeamId in app.json (or APPLE_TEAM_ID)');
  const auth = [
    '-allowProvisioningUpdates',
    '-authenticationKeyPath',
    keyPath,
    '-authenticationKeyID',
    keyId,
    '-authenticationKeyIssuerID',
    issuerId,
  ];
  const workspace = readdirSync(join(root, 'ios')).find((f) => f.endsWith('.xcworkspace'));
  if (!workspace) die('prebuild did not generate the .xcworkspace');
  const scheme = workspace.replace(/\.xcworkspace$/, '');
  const archive = join(out, `${scheme}-${tag}.xcarchive`);
  rmSync(archive, { recursive: true, force: true });
  run('xcodebuild', [
    'archive',
    '-workspace',
    join(root, 'ios', workspace),
    '-scheme',
    scheme,
    '-configuration',
    'Release',
    '-destination',
    'generic/platform=iOS',
    '-archivePath',
    archive,
    ...auth,
    `DEVELOPMENT_TEAM=${teamId}`,
    'CODE_SIGN_STYLE=Automatic',
  ]);
  const appDir = join(archive, 'Products/Applications');
  const app = readdirSync(appDir).find((f) => f.endsWith('.app'));
  checkBundle(readFileSync(join(appDir, app, 'main.jsbundle')), 'iOS archive');

  const exportWith = (destination, dir) => {
    const plist = join(out, `ExportOptions-${destination}.plist`);
    writeFileSync(plist, exportOptions(destination, teamId));
    rmSync(dir, { recursive: true, force: true });
    run('xcodebuild', [
      '-exportArchive',
      '-archivePath',
      archive,
      '-exportOptionsPlist',
      plist,
      '-exportPath',
      dir,
      ...auth,
    ]);
  };
  const exportDir = join(out, `ios-${tag}`);
  exportWith('export', exportDir);
  const ipa = readdirSync(exportDir).find((f) => f.endsWith('.ipa'));
  if (!ipa) die('the export produced no .ipa');
  const finalIpa = join(out, `${expo.slug}-${tag}.ipa`);
  renameSync(join(exportDir, ipa), finalIpa);
  console.log(`\nIPA: ${finalIpa}`);
  if (!upload) return;
  exportWith('upload', join(out, `ios-${tag}-upload`));
  console.log(
    `\n${expo.version} (${buildNumber}) sent to App Store Connect; it shows up in TestFlight after processing.`,
  );
}

function exportOptions(destination, teamId) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>${destination}</string>
  <key>teamID</key><string>${teamId}</string>
  <key>signingStyle</key><string>automatic</string>
  <key>uploadSymbols</key><true/>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict>
</plist>
`;
}

/** One file from inside a zip (APK/AAB), as a Buffer. */
function unzipEntry(zip, entry) {
  const r = spawnSync('unzip', ['-p', zip, entry], { maxBuffer: 1 << 30 });
  if (r.status !== 0) die(`could not read ${entry} from ${zip}`);
  return r.stdout;
}

/** KEY=value per line (comments and single/double quotes accepted). Nothing is printed. */
function readEnvFile(file) {
  const values = {};
  if (!existsSync(file)) return values;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m) values[m[1]] = m[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}

function gitRoot() {
  const r = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: root, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : resolve(root, '../..');
}

function gitHead() {
  const r = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : undefined;
}
