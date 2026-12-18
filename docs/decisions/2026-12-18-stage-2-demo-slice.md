# Decisions — stage 2 demo slice

## 2026-12-18 — Stage 2 time entries, first slice for the 16:00 demo

- **One branch for contract, API, admin and mobile instead of the plan's four tracks.** The plan
  (`docs/superpowers/plans/2026-12-18-stage-2-time-entries.md`) splits stage 2 into Track 0, A, B and C with separate
  PRs. With a demo on production the same afternoon, the slice ships as one PR with atomic commits in the plan's merge
  order (contract and migration, then API, then admin and mobile), so each commit still builds on its own.
- **Device pairing codes (D6) are left for the next PR.** The phone keeps the stage 1 registration (an admin signs
  in on the phone and registers it). The rest of stage 2 does not depend on how the device got its token.
- **Native modules first.** `expo-sqlite` and `expo-crypto` go in the first commit and the iOS build number goes up
  to 2, so the native fingerprint of the TestFlight build is final early; later JS-only fixes ship by OTA.
- **No `@react-native-community/netinfo`.** Sync runs on "Sync now", on app foreground and on a periodic timer;
  adding netinfo would change the native fingerprint after the store build.
