# Decisions — 2026-12-18-mobile-firebase-config

## 2026-12-18 — Wire the Firebase project into the Expo app

- **Firebase config files stay out of git; `app.config.js` points at local copies.** The repository is public, so
  committing `google-services.json` / `GoogleService-Info.plist` would publish the Firebase API keys. Both names
  were already in the app `.gitignore` (template of the `react-native-mobile-app` skill), and the `mobile-release`
  skill keeps them in `~/.config/<slug>/` next to the other release credentials. The default path follows that
  layout (`$RELEASE_CREDENTIALS_DIR` or `~/.config/offline-time-tracking/`); `GOOGLE_SERVICES_JSON` /
  `GOOGLE_SERVICES_PLIST` override it for CI, which writes the files from secrets.
- **`app.config.js` layers over `app.json` instead of replacing it.** Only the two `googleServicesFile` keys are
  dynamic; everything else stays static in `app.json`, so the diff is small and open work on `app.json` does not
  conflict.
- **A missing default file warns and skips Firebase; a missing file named by an env var fails.** A fresh clone
  (or a contributor without access to the Firebase project) can still prebuild and run the app, which uses no
  Firebase SDK yet. An explicit path that does not exist is a broken CI setup and must stop the build.
- **No Firebase SDK in this change.** Only the native config files are wired; analytics, messaging and crashlytics
  come with the feature that needs them.
