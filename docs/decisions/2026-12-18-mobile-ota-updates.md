# Decisions — mobile OTA updates

## 2026-12-18 — OTA updates with expo-updates against the OTA panel

- **OTA comes from our own server, never EAS.** `expo-updates` points at `https://ota.engenhariainversa.com.br`
  (expo-open-ota, app "Offline Time Tracking"), published with its CLI `eoas` pinned in devDependencies, like Opa
  Pingou, Piki Digital and termhub. Pedro's rule: no EAS Build, Submit or Update.
- **Manifests are code signed.** The app's public certificate (downloaded from the panel, identical to the one the
  server returns) is committed at `apps/mobile/certs/ota-certificate.pem`; the private key stays on the server. The
  downloaded file held no secret, so nothing went to `~/.config/offline-time-tracking/`; only the publishing token
  will (or to the Keychain).
- **runtimeVersion uses the `fingerprint` policy, not `appVersion`.** The current deploy-kit `mobile-release` skill
  and Piki use it: a native change is detected without anyone remembering to bump `version`, so an update never
  lands on a binary without the native module. Opa Pingou and termhub still use `appVersion`; we follow the skill.
- **Two channels, `staging` and `production`, both on the production API.** They already exist in the panel, each
  linked to its branch. There is no staging API yet, so `scripts/profiles.mjs` gives both the production URL;
  `staging` is for internal builds to try an update first. When a staging API exists, only its URL changes.
- **Builds without a profile ask for channel `development`.** No such channel exists, so dev builds never get an
  update (skill default).
- **Production OTA only from a `vX.Y.Z` tag, staging from any clean commit** (skill rule).
- **`platforms: ["ios", "android"]`.** `expo export`, which `eoas publish` runs with no `--platform`, also bundled
  web and failed (no `react-native-web`); the app has no web target. Same as Opa Pingou and termhub.
- **`--dry-run` in the publish script.** Runs the same `expo export` with the profile env and checks both bundles'
  API URL without a token or an upload, so the pipeline can be verified before Pedro authorizes a real publish.
- **No release (store build) script and no `APS_ENVIRONMENT` in this PR.** The task is OTA; the native release
  scripts of the skill come with the first store build. `APS_ENVIRONMENT` only matters once
  `expo-notifications` is added.
