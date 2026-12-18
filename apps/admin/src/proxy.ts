import { NextResponse, type NextRequest } from 'next/server';
import { createSetupStatus, LOGIN_PATH, setupRedirect, type SetupState } from './lib/setup-gate';

/**
 * First-admin gate (deploy-kit spa-app-shell): while no admin exists every route goes to /setup; once one
 * exists, /setup goes to the login. Session checks stay in the pages (requireSessionToken).
 *
 * It only avoids showing a login nobody can use. The API is what protects setup: POST /setup requires the
 * token even if someone skips this proxy, and with the API down (`unknown`) nobody is redirected.
 */
export function setupProxy(setupStatus: () => Promise<SetupState>) {
  return async function proxy(req: NextRequest) {
    const target = setupRedirect(req.nextUrl.pathname, await setupStatus(), { loginPath: LOGIN_PATH });
    // Absolute here: Next parses a proxy's Location with `new URL()` (a relative one throws "Invalid URL") and
    // then rewrites same-host redirects to a relative Location itself. docs/lessons/2026-12-18-next-proxy-relative-location.md
    if (target) return NextResponse.redirect(new URL(target, req.nextUrl));
    return NextResponse.next();
  };
}

const API_URL = (process.env.API_URL ?? 'http://localhost:4050').replace(/\/+$/, '');

/**
 * `pendingTtlMs: 0`: "required" is never cached, only "done" (forever). With the skill's 5 s cache the redirect
 * that follows a successful setup (/login?setup=ok) arrives while "required" is still cached and bounces back to
 * /setup; the proxy bundle does not share memory with the server action, so it cannot be invalidated. The cost
 * is one GET /setup/status per request, only while setup is pending.
 */
export const proxy = setupProxy(createSetupStatus({ url: `${API_URL}/setup/status`, pendingTtlMs: 0 }));

/** Static files stay out; pages, /login, /logout and /setup go through the gate. */
export const config = {
  matcher: ['/((?!_next/|favicon.ico|icon|apple-icon|robots.txt|.*\\.(?:png|jpg|svg|ico|webp|css|js|woff2?)$).*)'],
};
