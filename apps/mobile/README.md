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
