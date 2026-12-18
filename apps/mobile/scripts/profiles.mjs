// Build profiles: the env baked into a native build AND into the OTA bundle published for it.
// scripts/ota-publish.mjs (and the future release script) exports this before running Expo, with EXPO_NO_DOTENV=1,
// so a bundle never picks up a local .env. One place per environment; there is no eas.json.
const base = {
  EXPO_PUBLIC_API_MODE: 'http',
};

// Both channels point at the production API: there is no staging API yet. `staging` is the channel internal
// (TestFlight / internal testing) builds listen on, so an update can be tried there before `production`.
// When a staging API exists, change only its EXPO_PUBLIC_API_URL here.
/** @type {Record<'staging' | 'production', Record<string, string>>} */
export const profiles = {
  staging: {
    ...base,
    OTA_CHANNEL: 'staging',
    EXPO_PUBLIC_API_URL: 'https://ott-api.soupedrogoiano.dev',
  },
  production: {
    ...base,
    OTA_CHANNEL: 'production',
    EXPO_PUBLIC_API_URL: 'https://ott-api.soupedrogoiano.dev',
  },
};

/** Env of a profile, or `undefined` for an unknown name. */
export function profileEnv(name) {
  return Object.hasOwn(profiles, name) ? profiles[name] : undefined;
}

/** Checks the entries (variable names, single-line values, no placeholders, channel = profile name). */
export function assertProfiles() {
  for (const [name, env] of Object.entries(profiles)) {
    for (const [key, value] of Object.entries(env)) {
      if (!/^[A-Z_][A-Z0-9_]*$/.test(key) || /[\n\r]/.test(String(value))) {
        throw new Error(`profile ${name}: invalid entry ${key}`);
      }
      if (String(value).includes('<')) throw new Error(`profile ${name}: ${key} still has a placeholder`);
    }
    if (env.OTA_CHANNEL !== name) throw new Error(`profile ${name}: OTA_CHANNEL must be "${name}"`);
  }
}
