// node --test: the OTA gate rules (scripts/ota-gate.mjs) without git or Expo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decideChanges, decideOrder, decideRuntime } from './ota-gate.mjs';

test('skips when the diff is unknown', () => {
  assert.equal(decideChanges(undefined).publish, false);
});

test('skips when apps/mobile/package.json changed, even with JS changes', () => {
  const d = decideChanges(['apps/mobile/src/app.tsx', 'apps/mobile/package.json']);
  assert.equal(d.publish, false);
  assert.match(d.reason, /store build/);
});

test('skips when nothing the app bundles changed', () => {
  assert.equal(decideChanges(['apps/api/src/main.ts', 'docs/x.md', '.github/workflows/a.yml']).publish, false);
  assert.equal(decideChanges([]).publish, false);
});

test('publishes on app or workspace package changes', () => {
  assert.equal(decideChanges(['apps/mobile/src/features/x/view/X.tsx']).publish, true);
  assert.equal(decideChanges(['packages/api-contract/src/index.ts']).publish, true);
  assert.equal(decideChanges(['pnpm-lock.yaml']).publish, true);
  assert.equal(decideChanges(['package.json']).publish, true);
});

test('another package.json is not the app one', () => {
  assert.equal(decideChanges(['apps/admin/package.json']).publish, false);
  assert.equal(decideChanges(['packages/api-contract/package.json']).publish, true);
});

const build = (runtimeVersion) => ({ runtimeVersion, version: '0.1.0', buildNumber: '1' });

test('runtime: publishes when a platform matches its store build', () => {
  const d = decideRuntime({ ios: 'a', android: 'b' }, { ios: build('a'), android: undefined });
  assert.equal(d.publish, true);
  assert.equal(d.lines.length, 2);
});

test('runtime: skips when the fingerprint changed on every platform', () => {
  const d = decideRuntime({ ios: 'a2', android: 'b2' }, { ios: build('a'), android: build('b') });
  assert.equal(d.publish, false);
  assert.match(d.lines[0], /fingerprint changed/);
});

test('runtime: skips when there is no store build yet', () => {
  assert.equal(decideRuntime({ ios: 'a', android: 'b' }, {}).publish, false);
});

test('order: publishes without a record or when newer', () => {
  assert.equal(decideOrder('b'.repeat(40), undefined, () => false).publish, true);
  assert.equal(decideOrder('b'.repeat(40), 'a'.repeat(40), () => false).publish, true);
});

test('order: skips a commit already published or older than the last publish', () => {
  assert.equal(decideOrder('a'.repeat(40), 'a'.repeat(40), () => false).publish, false);
  assert.equal(decideOrder('a'.repeat(40), 'b'.repeat(40), () => true).publish, false);
});
