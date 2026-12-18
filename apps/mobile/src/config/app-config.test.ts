/* eslint-disable @typescript-eslint/no-require-imports */
// Jest runs this in Node, but the app's tsconfig has no Node types (they would leak into React Native code), so the
// few Node APIs used here are typed by hand.
declare const __dirname: string;
const { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs') as {
  mkdirSync: (path: string) => void;
  mkdtempSync: (prefix: string) => string;
  readFileSync: (path: string, encoding: 'utf8') => string;
  rmSync: (path: string, options: { recursive: boolean; force: boolean }) => void;
  writeFileSync: (path: string, data: string) => void;
};
const { tmpdir } = require('node:os') as { tmpdir: () => string };
const { join } = require('node:path') as { join: (...parts: string[]) => string };

type Env = Record<string, string | undefined>;
type ExpoConfig = Record<string, unknown> & { extra?: { ota?: { url?: string; appId?: string } } };
type WithOta = ExpoConfig & {
  runtimeVersion: { policy: string };
  updates: {
    enabled: boolean;
    url?: string;
    checkAutomatically?: string;
    fallbackToCacheTimeout?: number;
    codeSigningCertificate?: string;
    codeSigningMetadata?: { keyid: string; alg: string };
    requestHeaders?: Record<string, string>;
  };
};

// app.config.js is CommonJS, loaded by the Expo CLI; the OTA rules are tested through its exports.
const { withOta, otaMissing } = require('../../app.config.js') as {
  withOta: (config: ExpoConfig, env: Env, root: string) => WithOta;
  otaMissing: (config: ExpoConfig, root: string) => string[];
};

const OTA = { url: 'https://ota.example.test/manifest', appId: '00000000-0000-4000-8000-000000000000' };
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ott-app-config-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function withCertificate() {
  mkdirSync(join(root, 'certs'));
  writeFileSync(join(root, 'certs', 'ota-certificate.pem'), 'public certificate');
}

describe('app.config.js OTA setup', () => {
  it('keeps updates off and names what is missing', () => {
    const config = { name: 'OTT' };
    expect(otaMissing(config, root)).toEqual([
      'extra.ota.url in apps/mobile/app.json',
      'extra.ota.appId in apps/mobile/app.json',
      'apps/mobile/certs/ota-certificate.pem',
    ]);
    expect(withOta(config, {}, root).updates).toEqual({ enabled: false });
    expect(withOta(config, {}, root).runtimeVersion).toEqual({ policy: 'fingerprint' });
  });

  it('needs the certificate even with the url and the app id', () => {
    expect(otaMissing({ extra: { ota: OTA } }, root)).toEqual(['apps/mobile/certs/ota-certificate.pem']);
  });

  it('points at the OTA server with the app id, the profile channel and code signing', () => {
    withCertificate();
    const config = withOta({ name: 'OTT', extra: { ota: OTA } }, { OTA_CHANNEL: 'staging' }, root);
    expect(config.name).toBe('OTT');
    expect(config.runtimeVersion).toEqual({ policy: 'fingerprint' });
    expect(config.updates).toEqual({
      url: OTA.url,
      enabled: true,
      checkAutomatically: 'ON_LOAD',
      fallbackToCacheTimeout: 3000,
      codeSigningCertificate: './certs/ota-certificate.pem',
      codeSigningMetadata: { keyid: 'main', alg: 'rsa-v1_5-sha256' },
      requestHeaders: { 'expo-app-id': OTA.appId, 'expo-channel-name': 'staging' },
    });
  });

  it('uses a channel the server does not have when no profile is set (dev builds get no update)', () => {
    withCertificate();
    const config = withOta({ extra: { ota: OTA } }, {}, root);
    expect(config.updates.requestHeaders?.['expo-channel-name']).toBe('development');
  });

  it('drops code signing only for DISABLE_CODE_SIGNING=1 (expo start)', () => {
    withCertificate();
    const config = withOta({ extra: { ota: OTA } }, { DISABLE_CODE_SIGNING: '1' }, root);
    expect(config.updates.codeSigningCertificate).toBeUndefined();
    expect(config.updates.codeSigningMetadata).toBeUndefined();
    expect(config.updates.enabled).toBe(true);
  });

  it('ships the committed app.json and certificate with OTA on', () => {
    const appRoot = join(__dirname, '..', '..');
    const { expo } = JSON.parse(readFileSync(join(appRoot, 'app.json'), 'utf8')) as { expo: ExpoConfig };
    expect(otaMissing(expo, appRoot)).toEqual([]);
    // `expo export` (run by `eoas publish`) bundles every platform in the config; there is no web app.
    expect(expo.platforms).toEqual(['ios', 'android']);
  });
});
