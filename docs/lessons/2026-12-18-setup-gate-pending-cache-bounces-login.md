# Right after the first admin is created, /login shows the /setup form again

- **Symptom:** after a successful `POST /setup`, the browser lands on `/login?setup=ok` but the page shows the
  "First admin" form; a few seconds later `/login` works.
- **Cause:** the admin proxy cached `GET /setup/status → required` for 5 s (`pendingTtlMs`, the deploy-kit
  default). The redirect that follows the setup arrives inside that window, so the proxy sends it back to
  `/setup`. The proxy bundle does not share memory with the server action, so the action cannot invalidate it.
- **Fix:** `createSetupStatus({ ..., pendingTtlMs: 0 })` in `apps/admin/src/proxy.ts`: "required" is never
  cached, "done" is cached forever. Costs one status call per request, only while setup is pending.
- **How to avoid:** a cache that gates a one-way transition must only cache the final state. Test the flow end to
  end on a running server (`next start`), not only the gate functions.
- **Evidence:** fixed · first-admin setup · verified in the browser against `next start` + the built API.
