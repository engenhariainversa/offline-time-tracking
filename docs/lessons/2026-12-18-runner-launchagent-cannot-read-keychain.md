# The macOS runner cannot read a login Keychain item that the same user reads in a terminal

- **Symptom:** the Mobile runner check prints `missing  OTA token (Keychain offline-time-tracking-ota-token ...)`,
  while `security find-generic-password -s offline-time-tracking-ota-token -w` works in a terminal of the same user
  on the same Mac.
- **Cause:** `svc.sh install` writes the runner's LaunchAgent with `SessionCreate: true`. The runner then runs in a
  new security session where the login Keychain is not unlocked, so reading a secret fails without a prompt.
  Files under `~/.config` are readable as usual.
- **Fix:** keep the token in the file fallback `ota-publish.mjs` already reads,
  `~/.config/offline-time-tracking/ota-token` (chmod 600), and leave `SessionCreate` alone. Turning it off would hand
  every job the whole unlocked login Keychain.
- **How to avoid:** secrets that a runner job needs go in files under `~/.config/<slug>/` (chmod 600), not only in
  the Keychain. The runner check reports them.
- **Evidence:** observed · mobile CD · Mobile runner check run 50354891860.
