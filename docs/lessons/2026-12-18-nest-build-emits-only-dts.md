# `nest build` emits only `.d.ts` files (no `dist/main.js`)

- **Symptom:** the API container restarts in a loop with `Error: Cannot find module '/app/apps/api/dist/main.js'`;
  inside the build stage `apps/api/dist` holds only `*.d.ts` files. The Dockerfile guard
  `test -f /out/api/dist/main.js` fails the `api-build` stage.
- **Cause:** `"incremental": true` in `apps/api/tsconfig.json` writes `tsconfig.tsbuildinfo` next to the
  tsconfig. `nest build` (`deleteOutDir: true`) wipes `dist/`, but tsc still trusts the stale `.tsbuildinfo`
  (from an earlier local build, copied into the Docker context) and believes the JavaScript is up to date,
  so it re-emits only declarations.
- **Fix:** removed `incremental` from `apps/api/tsconfig.json` and added `*.tsbuildinfo` to `.dockerignore`.
  Separately, `pnpm deploy` packs the app like `npm pack`: without a `files` field it applies `.gitignore`
  and drops `dist/`, so `apps/api/package.json` declares `"files": ["dist", "migrations"]`.
- **How to avoid:** never combine `incremental` with an output folder that the build deletes. The `api-build`
  stage checks that `dist/main.js` and `migrations/` exist in the deployed folder before the image is made.
- **Evidence:** confirmed · stage 1 setup · production compose smoke test (`migrate` → `seed` → `up --wait`,
  all services healthy) after the fix.
