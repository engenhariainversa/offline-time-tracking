# Android build fails: resource drawable/splashscreen_logo not found

- **Symptom:** `:app:processDebugResources` → `Android resource linking failed ... error: resource
  drawable/splashscreen_logo (aka dev.engenhariainversa.ott:drawable/splashscreen_logo) not found.`
- **Cause:** the `expo-splash-screen` plugin in `apps/mobile/app.json` has no `image`, but the generated Android
  theme still references `@drawable/splashscreen_logo`. A clean prebuild does not help.
- **Fix:** temporary, for a dev run: an empty shape drawable at
  `android/app/src/main/res/drawable/splashscreen_logo.xml` (generated folder, not committed). The real fix is to give
  the plugin an `image` (the brand logo) in `app.json`.
- **How to avoid:** CI does not build Android; the first Android build after a splash change should run locally.
- **Evidence:** observed · stage 2 · local Android dev build 2026-12-18 (Pixel 9).
