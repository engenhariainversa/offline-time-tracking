# A summary step fails with exit 1 when its last `[ -n ... ] && echo` sees an empty value

- **Symptom:** the "Summary" step of the Mobile OTA run is red with only `##[error]Process completed with exit code 1.`
  (no message), although every earlier step was fine and the gate had decided to skip.
- **Cause:** Actions runs `run:` with `bash -e`. The block ended with `[ -n "$RUNTIME" ] && echo ...`; with `RUNTIME`
  empty (the fingerprint step was skipped) the test returns 1, `&&` does not run `echo`, and that 1 becomes the
  exit status of the block and of the step. `set -e` ignores a failing command in an `&&` list except when it is
  the last one.
- **Fix:** `if [ -n "$RUNTIME" ]; then echo ...; fi` in `.github/workflows/mobile-ota.yml`.
- **How to avoid:** in workflow scripts, use `if ...; then ...; fi` for optional output, never `test && cmd` as the
  last line; exercise the "skipped" branch of a step once (`CHANGES=x RUNTIME= bash -e -c '<block>'`).
- **Evidence:** fixed · mobile CD · Mobile OTA run on the PR #9 merge.
