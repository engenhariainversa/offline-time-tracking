# `eoas publish` fails on a web bundle the app does not have

- **Symptom:** `Web Bundling failed ... Unable to resolve module react-native-web/dist/index` from
  `expo-router/build/renderRootComponent.js`, while exporting an OTA update (`expo export`, run by
  `eoas publish` or `ota:publish --dry-run`).
- **Cause:** `eoas publish --platform all` runs `expo export` with no `--platform`, which exports every platform
  in the Expo config. Without a `platforms` key Expo includes `web` (react-dom is installed), and the app has no
  `react-native-web`.
- **Fix:** `"platforms": ["ios", "android"]` in `apps/mobile/app.json`.
- **How to avoid:** `src/config/app-config.test.ts` asserts the platforms; run
  `pnpm --filter mobile ota:publish staging --dry-run` before the first real publish.
- **Evidence:** fixed · mobile OTA PR · dry run green for ios and android after the change.
