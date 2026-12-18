// Sends an Android build made by scripts/release.mjs to testers or to Google Play. Runs on the build machine (hulk);
// the "Mobile store build" workflow calls it only when the matching repository variable is on.
//
//   node scripts/distribute.mjs firebase <apk> [--notes "what changed"]   # Firebase App Distribution
//   node scripts/distribute.mjs play <aab> [--track internal]              # Google Play, as a draft release
//
// Credentials (RELEASE_CREDENTIALS_DIR, default ~/.config/offline-time-tracking; never in the repo, never printed):
//   firebase-service-account.json  service account with the "Firebase App Distribution Admin" role
//   google-services.json           its Android app id (mobilesdk_app_id) is the App Distribution target
//   release.env                    FIREBASE_TESTER_GROUPS=<comma-separated group aliases>
//   play-service-account.json      service account invited in the Play Console with release rights on the app
//
// Play: the release goes to the track as a DRAFT (`status: draft`), never to review or to users; someone rolls it
// out in the Play Console. The Play API only takes a package for an app that already has one: the first AAB goes
// by hand through the Play Console.
/* global process, console, fetch, Buffer */
import { spawnSync } from 'node:child_process';
import { sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIREBASE_TOOLS = 'firebase-tools@16.0.1';
const PLAY_API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const PLAY_UPLOAD = 'https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications';
const USAGE = 'usage: node scripts/distribute.mjs <firebase <apk> [--notes "..."] | play <aab> [--track internal]>';

function die(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

const [target, file, ...rest] = process.argv.slice(2);
if (!['firebase', 'play'].includes(target) || !file) die(USAGE);
const opts = {};
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === '--notes' || rest[i] === '--track') opts[rest[i].slice(2)] = rest[++i];
  else die(`unknown argument: ${rest[i]}\n${USAGE}`);
}
const artifact = resolve(file);
if (!existsSync(artifact)) die(`${artifact} does not exist`);

const { expo } = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
const credDir = resolve(process.env.RELEASE_CREDENTIALS_DIR || join(homedir(), '.config', expo.slug));
const credential = (name) => {
  const path = join(credDir, name);
  if (!existsSync(path)) die(`${path} is missing (README.md, "Store builds")`);
  return path;
};

if (target === 'firebase') await firebase();
else await play();

async function firebase() {
  if (!artifact.endsWith('.apk')) die('Firebase App Distribution takes the .apk');
  const serviceAccount = credential('firebase-service-account.json');
  const googleServices = JSON.parse(readFileSync(credential('google-services.json'), 'utf8'));
  const client = googleServices.client?.find(
    (c) => c.client_info?.android_client_info?.package_name === expo.android.package,
  );
  const appId = client?.client_info?.mobilesdk_app_id;
  if (!appId) die(`google-services.json has no Android app for ${expo.android.package}`);
  const groups = process.env.FIREBASE_TESTER_GROUPS || readEnv(join(credDir, 'release.env')).FIREBASE_TESTER_GROUPS;
  if (!groups) die('set FIREBASE_TESTER_GROUPS (release.env): the App Distribution tester group aliases');
  const notes = opts.notes || gitSubject();
  const r = spawnSync(
    'pnpm',
    [
      'dlx',
      FIREBASE_TOOLS,
      'appdistribution:distribute',
      artifact,
      '--app',
      appId,
      '--groups',
      groups,
      '--release-notes',
      notes,
    ],
    { cwd: root, stdio: 'inherit', env: { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: serviceAccount } },
  );
  if (r.status !== 0) process.exit(r.status ?? 1);
  console.log(`==> ${artifact} sent to App Distribution groups: ${groups}`);
}

async function play() {
  if (!artifact.endsWith('.aab')) die('Google Play takes the .aab');
  const track = opts.track || 'internal';
  const sa = JSON.parse(readFileSync(credential('play-service-account.json'), 'utf8'));
  const token = await serviceAccountToken(sa);
  const app = `${PLAY_API}/${encodeURIComponent(expo.android.package)}`;
  const request = async (method, url, init = {}) => {
    const res = await fetch(url, { method, ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers } });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) throw new Error(`Google Play ${method} → ${res.status} ${data?.error?.message ?? ''}`);
    return data;
  };
  const json = (body) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const edit = await request('POST', `${app}/edits`, json({}));
  try {
    const bundle = await request(
      'POST',
      `${PLAY_UPLOAD}/${encodeURIComponent(expo.android.package)}/edits/${edit.id}/bundles?uploadType=media`,
      { headers: { 'Content-Type': 'application/octet-stream' }, body: readFileSync(artifact) },
    );
    console.log(`==> uploaded versionCode ${bundle.versionCode}`);
    await request(
      'PUT',
      `${app}/edits/${edit.id}/tracks/${track}`,
      json({
        track,
        releases: [
          {
            name: `${expo.version} (${bundle.versionCode})`,
            versionCodes: [String(bundle.versionCode)],
            status: 'draft',
            releaseNotes: [{ language: 'en-US', text: (opts.notes || gitSubject()).slice(0, 500) }],
          },
        ],
      }),
    );
    await request('POST', `${app}/edits/${edit.id}:commit?changesNotSentForReview=true`);
    console.log(`==> draft release on the "${track}" track; roll it out in the Play Console`);
  } catch (err) {
    await request('DELETE', `${app}/edits/${edit.id}`).catch(() => {});
    die(err.message);
  }
}

/** OAuth token of a Google service account (RS256 JWT → token endpoint). */
async function serviceAccountToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const tokenUri = sa.token_uri ?? 'https://oauth2.googleapis.com/token';
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const claims = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  };
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64(claims)}`;
  const signature = sign('sha256', Buffer.from(unsigned), sa.private_key).toString('base64url');
  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const data = await res.json();
  if (!res.ok) die(`the Play service account was refused: ${res.status} ${data.error ?? ''}`);
  return data.access_token;
}

function readEnv(path) {
  const values = {};
  if (!existsSync(path)) return values;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m) values[m[1]] = m[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}

function gitSubject() {
  const r = spawnSync('git', ['log', '-1', '--format=%s (%h)'], { cwd: root, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : 'new build';
}
