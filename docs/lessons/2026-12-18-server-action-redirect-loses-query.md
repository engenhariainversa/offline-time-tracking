# Server action `redirect('/login?setup=ok')` ends on a bare `/login`

- **Symptom:** the `/setup` server action calls `redirect('/login?setup=ok')`; the browser ends on `/login`
  without the query, so the success notice never shows. Opening `/login?setup=ok` directly works.
- **Cause:** not fully isolated. After an action Next also re-renders the current route, and `/setup/page.tsx`
  redirects to a bare `/login` once setup is done (the proxy does the same for `/setup`); that redirect wins.
- **Fix:** the action returns `{ redirectTo }` instead of calling `redirect()`, and the form does
  `window.location.replace(redirectTo)` (full navigation), with a link as fallback
  (`apps/admin/src/app/setup/{actions.ts,setup-form.tsx}`).
- **How to avoid:** when the action's own change flips the page into a state where it redirects, do not rely on
  `redirect()` from the action: navigate from the client.
- **Evidence:** fixed · first-admin setup · verified in the browser against `next start` (notice shown).
