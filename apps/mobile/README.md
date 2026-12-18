# mobile

Expo / React Native app (development build, no Expo Go). Setup, commands and env vars: the root `README.md`.

## Firebase config files

The app is wired to the Firebase project `offline-time-tracking` (Android and iOS apps, both
`dev.engenhariainversa.ott`). Expo's prebuild copies the two native config files into the generated projects:

| File                       | Platform | `app.config.js` key          | Lands in                                         |
| -------------------------- | -------- | ---------------------------- | ------------------------------------------------ |
| `google-services.json`     | Android  | `android.googleServicesFile` | `android/app/` (+ Google Services Gradle plugin) |
| `GoogleService-Info.plist` | iOS      | `ios.googleServicesFile`     | `ios/OTT/` (Xcode resource)                      |

**They are not in git** (the repository is public; both names are in `.gitignore`). Each machine keeps its own
copies outside the repo, in the credentials folder shared with the release scripts (skill `mobile-release`):

```
~/.config/offline-time-tracking/          (chmod 700; RELEASE_CREDENTIALS_DIR overrides the folder)
  google-services.json                    (chmod 600)
  GoogleService-Info.plist                (chmod 600)
```

Get them from the Firebase console → Project settings → Your apps → download the config file of each app.

`app.config.js` resolves each file in this order:

1. `GOOGLE_SERVICES_JSON` / `GOOGLE_SERVICES_PLIST` (path, absolute or relative to `apps/mobile`). If set and the
   file does not exist, the config fails: a CI build never ships silently without Firebase.
2. `$RELEASE_CREDENTIALS_DIR/<file>`, default `~/.config/offline-time-tracking/<file>`.
3. Not found: a warning, and that platform is prebuilt without Firebase. Fine for a fresh clone and local UI work;
   release builds must have both files.

Check what was picked: `pnpm exec expo config --type prebuild | grep googleServicesFile`. After changing a file,
run a new dev build (`expo prebuild --clean` / `expo run:ios|android`); Metro alone does not pick it up.

### CI

Store each file as a secret (base64, e.g. `base64 -i google-services.json`) and write it to a temp path before the
build:

```bash
echo "$GOOGLE_SERVICES_JSON_B64" | base64 --decode > "$RUNNER_TEMP/google-services.json"
echo "$GOOGLE_SERVICES_PLIST_B64" | base64 --decode > "$RUNNER_TEMP/GoogleService-Info.plist"
export GOOGLE_SERVICES_JSON="$RUNNER_TEMP/google-services.json"
export GOOGLE_SERVICES_PLIST="$RUNNER_TEMP/GoogleService-Info.plist"
```

These files are client config (they end up inside the app binary anyway), not server credentials; they stay out of
the public repo so the API keys are not scraped. Restrict the keys in Google Cloud (Android package + SHA, iOS bundle
id). Firebase Admin SDK service-account JSONs are real secrets and never go near the app.

## OTA updates

JS-only changes reach installed builds over the air through `expo-updates` and **our own** OTA server,
`https://ota.engenhariainversa.com.br` (app "Offline Time Tracking" in the panel). No EAS anywhere: no EAS Build,
Submit or Update, no `eas.json`.

| What            | Where                                                                                                             |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| Server + app id | `extra.ota.url` / `extra.ota.appId` in `app.json` (the app id goes in the `expo-app-id` header)                   |
| Code signing    | `certs/ota-certificate.pem`: the app's **public** certificate, committed; the private key never leaves the server |
| Channel         | `OTA_CHANNEL` of the build profile (`scripts/profiles.mjs`), baked into the binary                                |
| Runtime version | `fingerprint` policy; `fingerprint.config.js` says what counts as a native change                                 |
| Config          | `app.config.js` (`withOta`); OTA is off and publishing refuses to run while anything is missing                   |

- **Channels.** `staging` and `production` exist on the server, each linked to the branch of the same name. Both
  profiles point at `https://ott-api.soupedrogoiano.dev` (there is no staging API yet); `staging` is what internal
  test builds listen on, so an update can be tried there first. A build without a profile (`expo run:ios`, dev
  client) asks for channel `development`, which the server does not have: dev builds never get an update.
- **Code signing.** The server signs every manifest (`rsa-v1_5-sha256`, `keyid: main`) and the app rejects one
  without a valid signature, so a compromised server or hijacked DNS cannot push JS to phones. Changing the
  certificate is a native change (new store build). `start`, `ios` and `android` set `DISABLE_CODE_SIGNING=1`:
  `expo start` has no private key to sign development manifests.
- **Boot.** Every cold start asks the server (`ON_LOAD`); an update that downloads within 3 s opens right away,
  a slower one opens on the next cold start.
- **What goes over the air.** Screens, logic, texts, styles, images imported by JS. **Not**: a new native
  library, config plugin, permission, icon, splash, name, `scheme`, `platforms` or the certificate. Those change
  the fingerprint, so the update simply does not reach older builds (and cannot break them): cut a store build.
  Check a runtime with `OTA_CHANNEL=production node node_modules/expo-updates/bin/cli runtimeversion:resolve
--platform ios --workflow managed` (in `apps/mobile`).
- **No web build.** `platforms` is `["ios", "android"]`: `expo export` (which `eoas publish` runs) would otherwise
  also bundle for web and fail, since the app has no `react-native-web`.

### Publishing an update

```bash
pnpm --filter mobile ota:publish staging --dry-run                 # export + checks; nothing is uploaded
pnpm --filter mobile ota:publish staging -m "fix the login text"
git tag v0.1.1 && pnpm --filter mobile ota:publish production      # production from a vX.Y.Z tag
pnpm --filter mobile ota:publish production --from-main            # or from the tip of origin/main (what CI does)
pnpm --filter mobile ota:publish production --rollout-percentage 20
```

`scripts/ota-publish.mjs`:

1. Refuses a dirty worktree (every update is a commit) and, for `production`, a HEAD without a `vX.Y.Z` tag
   (with `--from-main`: a HEAD that is not the tip of `origin/main`).
   Hotfix: `git switch -c hotfix/<x> vX.Y.Z`, fix, commit, `git tag vX.Y.(Z+1)`, publish from there.
2. Refuses while the OTA config is incomplete (`otaMissing` in `app.config.js`).
3. Reads the publishing token (an API key of the app, created in the OTA panel): `EOO_TOKEN`, else the macOS
   Keychain item `offline-time-tracking-ota-token`, else `~/.config/offline-time-tracking/ota-token` (chmod 600;
   `RELEASE_CREDENTIALS_DIR` overrides the folder). Never in the repo, never printed.
   `security add-generic-password -s offline-time-tracking-ota-token -a "$USER" -w` stores it in the Keychain.
4. Exports the profile env (`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_API_MODE=http`, `OTA_CHANNEL`) with
   `EXPO_NO_DOTENV=1`, so a local `.env` never ends up in an update; rebuilds the workspace packages the app
   imports; clears Metro's cache (it keeps `EXPO_PUBLIC_*` values already inlined).
5. Prints the iOS and Android runtime versions, then runs `eoas publish` (pinned in devDependencies) to the
   branch of the channel, both platforms. `--dry-run` also looks the token up (and says where it found it, never
   the value), then instead runs the same `expo export` into `dist/` and checks
   that both bundles point at the profile's API URL.

**One machine publishes**: the fingerprint is computed where you publish and must match the build's, so publish
from the Mac that builds the store binaries, from a clean checkout with `pnpm install` done. Roll back from the OTA
panel or by publishing again from the good tag.

## Store builds

Built on hulk (the Mac that also publishes OTA), never EAS: `scripts/release.mjs` (deploy-kit `mobile-release`).

```bash
pnpm --filter mobile release:ios staging                 # archive, sign, upload to App Store Connect (TestFlight)
pnpm --filter mobile release:ios production --no-upload  # IPA in apps/mobile/build/ only
pnpm --filter mobile release:android staging             # signed APK + AAB in apps/mobile/build/
pnpm --filter mobile distribute firebase build/<file>.apk  # Firebase App Distribution
pnpm --filter mobile distribute play build/<file>.aab      # Google Play, draft release on the internal track
```

- **Version numbers are manual.** Raise `ios.buildNumber` / `android.versionCode` in `app.json` (in a PR) above the
  last one sent before every store build; a used number is refused. `version` is the store version.
- **What it checks.** OTA config present, credentials outside the repo, one release at a time; `expo prebuild
--clean` with the profile env (`EXPO_NO_DOTENV=1`); Metro cache cleared; the bundle inside the IPA/APK/AAB points
  at the profile's API URL, or nothing is sent.
- **Runtime record.** After a build it writes the build's runtime version (fingerprint) to
  `~/.local/state/offline-time-tracking/store-build-<profile>-<platform>.json` on hulk. The OTA workflow only
  publishes to a runtime some store build has.
- **Signing.** iOS: automatic signing for team `S873WHF2TZ` through the team's App Store Connect API key (the same
  key Piki and Fullgym use on hulk; no Apple ID in Xcode). Android: the upload keystore, injected through Gradle
  properties; the generated `build.gradle` is untouched.

Credentials, all on hulk under `~/.config/offline-time-tracking/` (chmod 600, `RELEASE_CREDENTIALS_DIR` overrides)
or in its login Keychain; none in the repo or in GitHub secrets:

| What                      | Where                                                                                                | Status      |
| ------------------------- | ---------------------------------------------------------------------------------------------------- | ----------- |
| App Store Connect API key | `release.env`: `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_PATH`                        | set         |
| OTA publishing token      | `ota-token` (the runner cannot read the Keychain item: its LaunchAgent has its own security session) | **missing** |
| Firebase config files     | `google-services.json`, `GoogleService-Info.plist`                                                   | set         |
| Android upload keystore   | `android/upload.jks` + Keychain `offline-time-tracking-android-keystore`                             | **missing** |
| App Distribution          | `firebase-service-account.json` + `FIREBASE_TESTER_GROUPS` in `release.env`                          | **missing** |
| Google Play               | `play-service-account.json`                                                                          | **missing** |

## Continuous delivery

Two workflows run on the self-hosted runner `hulk-ott-mobile` (labels `ott`, `hulk`, `mobile`; setup and security
in `deploy/hulk-runner/README.md`). Neither ever runs for a pull request.

| Workflow                                          | Trigger              | What it does                                                             |
| ------------------------------------------------- | -------------------- | ------------------------------------------------------------------------ |
| `Mobile OTA` (`mobile-ota.yml`)                   | every push to `main` | publishes an OTA update to `production` (`MOBILE_OTA_CHANNEL` overrides) |
|                                                   | manual               | dry run only (export + checks, nothing is uploaded)                      |
| `Mobile store build` (`mobile-store.yml`)         | manual only          | iOS → TestFlight; Android → App Distribution / Play when enabled         |
| `Mobile runner check` (`mobile-runner-check.yml`) | manual only          | runner, tools and credentials present (no values), optional OTA dry run  |

**OTA on push to main** (`scripts/ota-gate.mjs`). Skipped, with the reason in the run summary, when the push:

1. changed `apps/mobile/package.json` (dependencies may have changed native code: run a store build);
2. changed nothing the app bundles (only the API, the admin, docs...);
3. has a native fingerprint that no store build recorded on hulk has (native change since the last store build, or
   no store build yet);
4. is already published, or older than the last publish on that channel.

Repository variables (Settings → Secrets and variables → Actions → Variables; not secrets):

| Variable                  | Default      | Effect                                                                                                   |
| ------------------------- | ------------ | -------------------------------------------------------------------------------------------------------- |
| `MOBILE_OTA_CHANNEL`      | `production` | channel a push to main publishes to (`staging` or `production`); production publishes with `--from-main` |
| `MOBILE_ANDROID_BUILD`    | off          | `true`: the store build workflow also builds Android                                                     |
| `MOBILE_APP_DISTRIBUTION` | off          | `true`: sends the APK to Firebase App Distribution                                                       |
| `MOBILE_PLAY_UPLOAD`      | off          | `true`: sends the AAB to Google Play as a draft (internal track)                                         |

Environments `mobile-ota` and `mobile-store` only accept deployments from `main`.
