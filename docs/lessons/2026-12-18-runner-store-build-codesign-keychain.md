# The iOS store build fails on the runner with errSecInternalComponent while signing

- **Symptom:** the "Mobile store build" workflow (iOS) stops in `[CP] Embed Pods Frameworks` with
  `/usr/bin/codesign --force --sign <identity> ... : errSecInternalComponent`, then `** ARCHIVE FAILED **` and exit 65.
  The same `pnpm --filter mobile release:ios production` run from a terminal of the same user on the same Mac
  archives, signs and uploads.
- **Cause:** the signing identity lives in the login Keychain, and the runner's LaunchAgent runs with
  `SessionCreate: true`, in a security session where the login Keychain is locked (same cause as
  `2026-12-18-runner-launchagent-cannot-read-keychain.md`). `codesign` cannot use the private key and fails without
  a prompt.
- **Fix (for the 2026-12-18 demo):** ran the release script from an interactive session on the build Mac, on the
  merged `main`, which uploaded build 0.1.0 (2) to TestFlight. Still open for the runner: a dedicated keychain file
  for signing (its password in a chmod 600 file under `~/.config/<slug>/`), unlocked and added to the search list by
  the job before `xcodebuild`, instead of turning off `SessionCreate`.
- **How to avoid:** the Mobile runner check should also try a `codesign` of a scratch file with the distribution
  identity, so a locked signing key shows up before a store build.
- **Evidence:** observed · stage 2 · Mobile store build run 50359322315 (failed); local release of the same commit
  succeeded.
