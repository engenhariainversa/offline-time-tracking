// Dynamic layer over app.json: Expo passes app.json's `expo` object in as `config`.
//
// Firebase native config files (google-services.json / GoogleService-Info.plist) are NOT in git: the repository is
// public. They live outside the repo in the credentials folder of the mobile-release skill
// (~/.config/<slug>/, or RELEASE_CREDENTIALS_DIR), and CI can point at its own copies through
// GOOGLE_SERVICES_JSON / GOOGLE_SERVICES_PLIST. A missing file only skips that platform's Firebase wiring (with a
// warning), so a fresh clone still prebuilds; release builds must have both.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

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

module.exports = ({ config, projectRoot }) => {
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
};
