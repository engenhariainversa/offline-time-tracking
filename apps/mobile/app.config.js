// Dynamic layer over app.json: Expo passes app.json's `expo` object in as `config`.
//
// Firebase native config files (google-services.json / GoogleService-Info.plist) are NOT in git: the repository is
// public. They live outside the repo in the credentials folder of the mobile-release skill
// (~/.config/<slug>/, or RELEASE_CREDENTIALS_DIR), and CI can point at its own copies through
// GOOGLE_SERVICES_JSON / GOOGLE_SERVICES_PLIST. A missing file only skips that platform's Firebase wiring (with a
// warning), so a fresh clone still prebuilds; release builds must have both.
//
// OTA updates (expo-updates against our own server, never EAS Update; see README.md, "OTA updates"):
// - Server: `extra.ota.url` in app.json (https://ota.engenhariainversa.com.br/manifest). The server hosts several
//   apps; `extra.ota.appId` goes in the `expo-app-id` header.
// - Code signing: the server signs every manifest with the app's private key (it never leaves the server);
//   `certs/ota-certificate.pem` (public, committed) goes into every build and the app rejects unsigned manifests.
// - Channel: `OTA_CHANNEL` from the build profile (scripts/profiles.mjs), sent as `expo-channel-name` and baked into
//   the binary. Unset (dev builds) it is `development`, a channel the server does not have: dev builds get nothing.
// - runtimeVersion: `fingerprint` policy (fingerprint.config.js says what counts). A JS-only change keeps the hash
//   and the update reaches installed builds; a native change changes it and needs a new store build.
// - Boot: `ON_LOAD` with a 3 s `fallbackToCacheTimeout`: an update that downloads within 3 s opens right away, a
//   slower one opens on the next cold start.
// - Without the URL, the app id or the certificate, OTA is OFF and scripts/ota-publish.mjs refuses to run.
// - `DISABLE_CODE_SIGNING=1` (the `start`/`ios`/`android` scripts): `expo start` has no private key to sign
//   development manifests. Release builds never set it.
/* global __dirname */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const OTA_CERTIFICATE = './certs/ota-certificate.pem';
const BOOT_UPDATE_TIMEOUT_MS = 3000;

function credentialsDir(slug) {
  return process.env.RELEASE_CREDENTIALS_DIR || path.join(os.homedir(), '.config', slug);
}

function resolveFile(projectRoot, envVar, raw, defaultPath) {
  const file = raw ? path.resolve(projectRoot, raw.replace(/^~(?=$|\/)/, os.homedir())) : defaultPath;
  if (fs.existsSync(file)) return file;
  if (raw) throw new Error(`${envVar} points to ${file}, which does not exist`);
  console.warn(`[app.config] ${path.basename(file)} not found at ${file}; set ${envVar} to wire Firebase.`);
  return undefined;
}

function withFirebase(config, projectRoot) {
  const dir = credentialsDir(config.slug);
  const googleServicesJson = resolveFile(
    projectRoot,
    'GOOGLE_SERVICES_JSON',
    process.env.GOOGLE_SERVICES_JSON,
    path.join(dir, 'google-services.json'),
  );
  const googleServicesPlist = resolveFile(
    projectRoot,
    'GOOGLE_SERVICES_PLIST',
    process.env.GOOGLE_SERVICES_PLIST,
    path.join(dir, 'GoogleService-Info.plist'),
  );

  return {
    ...config,
    ios: { ...config.ios, ...(googleServicesPlist && { googleServicesFile: googleServicesPlist }) },
    android: { ...config.android, ...(googleServicesJson && { googleServicesFile: googleServicesJson }) },
  };
}

/** What the app still misses to receive OTA updates (empty when it can). */
function otaMissing(config, root = __dirname) {
  const missing = [];
  const { url, appId } = config.extra?.ota ?? {};
  if (!url || url.includes('<')) missing.push('extra.ota.url in apps/mobile/app.json');
  if (!appId || appId.includes('<')) missing.push('extra.ota.appId in apps/mobile/app.json');
  if (!fs.existsSync(path.join(root, OTA_CERTIFICATE))) missing.push(`apps/mobile/${OTA_CERTIFICATE.slice(2)}`);
  return missing;
}

function withOta(config, env = process.env, root = __dirname) {
  const runtimeVersion = { policy: 'fingerprint' };
  if (otaMissing(config, root).length > 0) {
    return { ...config, runtimeVersion, updates: { enabled: false } };
  }
  const signing =
    env.DISABLE_CODE_SIGNING === '1'
      ? {}
      : {
          codeSigningCertificate: OTA_CERTIFICATE,
          codeSigningMetadata: { keyid: 'main', alg: 'rsa-v1_5-sha256' },
        };
  return {
    ...config,
    runtimeVersion,
    updates: {
      url: config.extra.ota.url,
      enabled: true,
      checkAutomatically: 'ON_LOAD',
      fallbackToCacheTimeout: BOOT_UPDATE_TIMEOUT_MS,
      ...signing,
      requestHeaders: {
        'expo-app-id': config.extra.ota.appId,
        'expo-channel-name': env.OTA_CHANNEL || 'development',
      },
    },
  };
}

module.exports = ({ config, projectRoot }) => withOta(withFirebase(config, projectRoot));
module.exports.withOta = withOta;
module.exports.otaMissing = otaMissing;
