'use server';

import { setupBody } from '@repo/api-contract';
import { headers } from 'next/headers';
import { ApiError, api } from '@/lib/api';
import { LOGIN_PATH } from '@/lib/setup-gate';

export interface SetupFormState {
  /** API error code (SETUP_TOKEN_INVALID, WEAK_PASSWORD, ...) or a local one (INVALID_INPUT). */
  error?: string;
  /** Human-readable detail for codes without a fixed text. */
  message?: string;
  /**
   * Where the browser goes next (full navigation done by the form). Not `redirect()`: after the action Next
   * also re-renders /setup, whose own redirect to a bare /login won the race and dropped `?setup=ok`.
   */
  redirectTo?: string;
  /** Returned so the form keeps what was typed. The token and the password NEVER come back. */
  values?: { name: string; email: string; companyName: string };
}

/**
 * Creates the first admin through POST /setup. Success, or setup already closed: go to the login, where the
 * new admin signs in with the email and password just chosen.
 */
export async function completeSetup(_prev: SetupFormState, form: FormData): Promise<SetupFormState> {
  const values = {
    name: String(form.get('name') ?? '').trim(),
    email: String(form.get('email') ?? '').trim(),
    companyName: String(form.get('companyName') ?? '').trim(),
  };
  const password = String(form.get('password') ?? '');
  if (password !== String(form.get('passwordConfirm') ?? '')) return { error: 'PASSWORD_MISMATCH', values };

  const parsed = setupBody.safeParse({
    token: String(form.get('token') ?? '').trim(),
    name: values.name,
    email: values.email,
    password,
    companyName: values.companyName || undefined,
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: 'INVALID_INPUT', message: `${issue?.path.join('.')}: ${issue?.message}`, values };
  }

  // nginx sets X-Real-IP from CF-Connecting-IP; the API trusts one hop (TRUST_PROXY=1) in production.
  const clientIp = (await headers()).get('x-real-ip');
  try {
    await api.setup(parsed.data, clientIp);
  } catch (err) {
    if (err instanceof ApiError && err.code === 'SETUP_CLOSED') return { redirectTo: `${LOGIN_PATH}?setup=closed` };
    if (err instanceof ApiError) return { error: err.code, message: err.message, values };
    return { error: 'UNKNOWN', values };
  }
  return { redirectTo: `${LOGIN_PATH}?setup=ok` };
}
