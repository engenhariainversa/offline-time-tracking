# Next.js proxy (middleware) redirect with a relative Location: 500 "Invalid URL"

- **Symptom:** every page of the admin answers 500 while `next start` logs
  `TypeError: Invalid URL` … `code: 'ERR_INVALID_URL', input: '/setup'` from `NextNodeServer.runMiddleware`.
  Unit tests that call the proxy function directly pass.
- **Cause:** `src/proxy.ts` returned `new NextResponse(null, { headers: { Location: '/setup' } })`. Next's adapter
  (`next/dist/server/web/adapter.js`) parses the `Location` of a proxy response with `new NextURL(location)`,
  which needs an absolute URL. It then rewrites same-host redirects to a relative `Location` on its own.
- **Fix:** `NextResponse.redirect(new URL(target, req.nextUrl))` in `apps/admin/src/proxy.ts`. The browser still
  gets a relative `Location` (Next relativizes it), so the public host behind nginx is not lost.
- **How to avoid:** in `proxy.ts`/`middleware.ts` always redirect with an absolute URL built from `req.nextUrl`.
  The "relative Location" rule applies to route handlers, not to the proxy. Check proxy changes against a running
  server (`next start`), not only with unit tests.
- **Evidence:** fixed · first-admin setup · verified with `next start` + curl (307 with relative `Location`).
