// No `server-only`: proxy.ts imports this file. Copied from deploy-kit `@repo/session/setup-gate`
// (OTT has no shared session package; the admin is the only web app).

/** First-admin route of the admin panel. */
export const SETUP_PATH = '/setup';
/** The panel's sign-in page. */
export const LOGIN_PATH = '/login';

/** `unknown` = the API did not answer: nobody is redirected (the API protects setup, not the proxy). */
export type SetupState = 'required' | 'done' | 'unknown';

/**
 * Where to send the request, or `null` to go on:
 * - setup pending: every route goes to `/setup` (login and panel pages included);
 * - setup done: `/setup` goes to the login;
 * - unknown state: go on (the page and the API decide).
 */
export function setupRedirect(
  pathname: string,
  state: SetupState,
  opts: { loginPath: string; setupPath?: string },
): string | null {
  const setupPath = opts.setupPath ?? SETUP_PATH;
  const onSetup = pathname === setupPath || pathname.startsWith(`${setupPath}/`);
  if (state === 'required') return onSetup ? null : setupPath;
  if (state === 'done') return onSetup ? opts.loginPath : null;
  return null;
}

export interface SetupStatusOptions {
  /** `${API_URL}/setup/status` (compose network in production). */
  url: string;
  fetch?: typeof fetch;
  now?: () => number;
  /** How long a `required: true` answer is reused before asking again. */
  pendingTtlMs?: number;
  timeoutMs?: number;
}

/**
 * Reads `GET /setup/status` with a per-process cache, so the proxy does not call the API on every click:
 * - `done` is kept forever: finished setup never reopens (the API writes the `admin_setup` mark);
 * - `required` is reused for `pendingTtlMs` (5 s): right after setup the admin leaves /setup;
 * - error, timeout or odd answer: `unknown`, not cached (the next request tries again).
 */
export function createSetupStatus(opts: SetupStatusOptions): () => Promise<SetupState> {
  const doFetch = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const ttl = opts.pendingTtlMs ?? 5_000;
  let done = false;
  let pendingSince: number | null = null;

  return async () => {
    if (done) return 'done';
    if (pendingSince !== null && now() - pendingSince < ttl) return 'required';
    try {
      const res = await doFetch(opts.url, { cache: 'no-store', signal: AbortSignal.timeout(opts.timeoutMs ?? 2_000) });
      if (!res.ok) return 'unknown';
      const body = (await res.json()) as { required?: unknown };
      if (body.required === false) {
        done = true;
        return 'done';
      }
      if (body.required === true) {
        pendingSince = now();
        return 'required';
      }
      return 'unknown';
    } catch {
      return 'unknown';
    }
  };
}
