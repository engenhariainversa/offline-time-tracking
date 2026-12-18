# Dev build opens on "Could not connect to the server"

- **Symptom:** right after `expo run:ios --no-bundler`, the app shows "There was a problem loading the project.
  … Failed to load app from http://<LAN IP>:8081 with error: Could not connect to the server."
- **Cause:** `--no-bundler` skips Metro, but `run:ios` still opens the dev client at the machine's LAN URL.
  Nothing listens on 8081 yet, so the dev launcher shows the error screen. The native build itself is fine.
- **Fix:** start Metro first (`pnpm exec expo start --dev-client --clear` in `apps/mobile`), then tap Reload,
  or open the localhost URL on the simulator:
  `xcrun simctl openurl booted "exp+offline-time-tracking://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081"`.
- **How to avoid:** start Metro before `expo run:ios --no-bundler` (README, "Mobile app").
- **Evidence:** fixed · first native iOS run · this PR.
