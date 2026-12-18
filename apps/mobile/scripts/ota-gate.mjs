// Decides whether a push to main publishes an OTA update (the "Mobile OTA" workflow runs it on the hulk runner).
//
//   node scripts/ota-gate.mjs changes <before-sha> <after-sha> <channel>  # git-only checks, before `pnpm install`
//   node scripts/ota-gate.mjs runtime <channel>                           # fingerprint guard, after `pnpm install`
//   node scripts/ota-gate.mjs record <channel>                            # after a publish: remember HEAD
//
// Each prints its reasons and writes `publish=true|false` (and `reason=...`) to $GITHUB_OUTPUT when set.
// Rules (docs/decisions/2026-12-18-mobile-cd.md):
// 1. The push changed apps/mobile/package.json: skip. Dependencies may have changed native code; that needs a store
//    build (the "Mobile store build" workflow, manual).
// 2. The push changed nothing the app bundles (only the API, the admin, docs...): skip, an update would ship the
//    same JS again.
// 3. Fingerprint guard: for each platform, the current runtime must match the runtime of the last store build of
//    that profile recorded on this machine (scripts/runtime-version.mjs). None matches: skip, the native app changed
//    since the last store build (or there is none yet), so no installed binary could take the update.
// 4. Order: runs are not cancelled (each push is judged on its own diff), so an older run could reach the runner
//    after a newer one. A commit that is already published, or older than the last one published on the channel
//    from this machine, is skipped.
/* global process, console */
import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const APP_PACKAGE_JSON = 'apps/mobile/package.json';
/** Paths whose change can alter the JS bundle (the app and the workspace packages it may import). */
export const BUNDLE_PATHS = ['apps/mobile/', 'packages/', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'];

/**
 * Rules 1 and 2 over the files a push changed (`undefined`: the diff could not be computed).
 * @returns {{ publish: boolean, reason: string }}
 */
export function decideChanges(files) {
  if (!files) {
    return { publish: false, reason: 'could not diff the push (new branch or force push): not publishing blindly' };
  }
  if (files.includes(APP_PACKAGE_JSON)) {
    return {
      publish: false,
      reason: `${APP_PACKAGE_JSON} changed: dependencies may have changed native code, so this needs a store build`,
    };
  }
  const relevant = files.filter((f) => BUNDLE_PATHS.some((p) => (p.endsWith('/') ? f.startsWith(p) : f === p)));
  if (relevant.length === 0) return { publish: false, reason: 'nothing the app bundles changed' };
  return { publish: true, reason: `${relevant.length} app file(s) changed` };
}

/**
 * Rule 3. `current`: { ios, android } runtime versions now; `builds`: { ios, android } last store build records.
 * @returns {{ publish: boolean, reason: string, lines: string[] }}
 */
export function decideRuntime(current, builds) {
  const lines = [];
  let matches = 0;
  for (const platform of ['ios', 'android']) {
    const build = builds[platform];
    if (!build) {
      lines.push(`${platform}: runtime ${current[platform]}, no store build recorded on this machine`);
    } else if (build.runtimeVersion === current[platform]) {
      matches++;
      lines.push(
        `${platform}: runtime ${current[platform]} matches store build ${build.version} (${build.buildNumber})`,
      );
    } else {
      lines.push(
        `${platform}: runtime ${current[platform]} differs from store build ${build.version} (${build.buildNumber}), ` +
          `runtime ${build.runtimeVersion}: native fingerprint changed`,
      );
    }
  }
  if (matches === 0) {
    return {
      publish: false,
      reason: 'no store build has the current runtime (native fingerprint changed, or no store build yet)',
      lines,
    };
  }
  return { publish: true, reason: `${matches} platform(s) have a store build with the current runtime`, lines };
}

function output(decision) {
  console.log(`==> ${decision.publish ? 'publish' : 'skip'}: ${decision.reason}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `publish=${decision.publish}\nreason=${decision.reason.replace(/[\r\n]/g, ' ')}\n`,
    );
  }
}

const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });

/**
 * Rule 4. `head`: the commit this run would publish; `last`: the commit last published on the channel.
 * `isAncestor(a, b)`: a is an ancestor of b.
 * @returns {{ publish: boolean, reason: string }}
 */
export function decideOrder(head, last, isAncestor) {
  if (!last) return { publish: true, reason: 'no previous publish recorded on this machine' };
  if (last === head) return { publish: false, reason: `${head.slice(0, 7)} is already published` };
  if (isAncestor(head, last)) {
    return { publish: false, reason: `${head.slice(0, 7)} is older than ${last.slice(0, 7)}, already published` };
  }
  return { publish: true, reason: `newer than the last publish (${last.slice(0, 7)})` };
}

function slug() {
  return JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo.slug;
}

function changedFiles(before, after) {
  const sha = /^[0-9a-f]{40}$/;
  if (!sha.test(before ?? '') || !sha.test(after ?? '') || /^0+$/.test(before)) return undefined;
  if (git('merge-base', '--is-ancestor', before, after).status !== 0) return undefined;
  const r = git('diff', '--name-only', before, after);
  if (r.status !== 0) return undefined;
  return r.stdout.split('\n').filter(Boolean);
}

async function main() {
  const [mode, ...args] = process.argv.slice(2);
  if (mode === 'changes') {
    const [before, after, channel] = args;
    if (!channel) throw new Error('usage: changes <before> <after> <channel>');
    const files = changedFiles(before, after);
    if (files) console.log(`changed files:\n${files.map((f) => `  ${f}`).join('\n')}`);
    const decision = decideChanges(files);
    if (!decision.publish) return output(decision);
    const { readOtaPublish } = await import('./runtime-version.mjs');
    const isAncestor = (a, b) => git('merge-base', '--is-ancestor', a, b).status === 0;
    const order = decideOrder(after, readOtaPublish(slug(), channel)?.commit, isAncestor);
    output(order.publish ? decision : order);
  } else if (mode === 'record') {
    const { writeOtaPublish } = await import('./runtime-version.mjs');
    const commit = git('rev-parse', 'HEAD').stdout.trim();
    const file = writeOtaPublish(slug(), args[0], { commit, publishedAt: new Date().toISOString() });
    console.log(`==> recorded ${commit.slice(0, 7)} as the last ${args[0]} publish in ${file}`);
  } else if (mode === 'runtime') {
    const { profileEnv } = await import('./profiles.mjs');
    const { readStoreBuild, resolveRuntimeVersion } = await import('./runtime-version.mjs');
    const env = profileEnv(args[0]);
    if (!env) throw new Error(`unknown channel: ${args[0]}`);
    const current = {};
    const builds = {};
    for (const platform of ['ios', 'android']) {
      current[platform] = resolveRuntimeVersion(platform, env);
      builds[platform] = readStoreBuild(slug(), args[0], platform);
    }
    const decision = decideRuntime(current, builds);
    for (const line of decision.lines) console.log(line);
    output(decision);
  } else {
    console.error(
      'usage: node scripts/ota-gate.mjs changes <before> <after> <channel> | runtime <channel> | record <channel>',
    );
    process.exit(2);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`error: ${err.message}`);
    process.exit(1);
  });
}
