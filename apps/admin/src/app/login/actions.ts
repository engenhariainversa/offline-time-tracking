'use server';

import { loginBody } from '@repo/api-contract';
import { redirect } from 'next/navigation';
import { ApiError, api } from '@/lib/api';
import { setSessionToken } from '@/lib/session';

export interface LoginState {
  error: string | null;
  email: string;
}

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') ?? '');
  const parsed = loginBody.safeParse({ email, password: String(form.get('password') ?? '') });
  if (!parsed.success) return { error: 'Enter a valid email and your password.', email };

  try {
    const res = await api.login(parsed.data);
    await setSessionToken(res.accessToken, res.expiresIn);
  } catch (err) {
    return { error: err instanceof ApiError ? err.message : 'Could not sign in.', email };
  }
  redirect('/');
}
