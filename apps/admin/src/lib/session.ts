import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

const COOKIE = 'ott_admin';

/** The admin JWT lives in an httpOnly cookie: page JavaScript never sees it. */
export async function setSessionToken(token: string, maxAgeSeconds: number) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSeconds,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function getSessionToken(): Promise<string | null> {
  return (await cookies()).get(COOKIE)?.value ?? null;
}

/** For pages behind login: the token, or a redirect to /login. */
export async function requireSessionToken(): Promise<string> {
  const token = await getSessionToken();
  if (!token) redirect('/login');
  return token;
}
