'use server';

import { redirect } from 'next/navigation';
import { clearSession } from './session';

/** "Sign out" in the profile menu: drops the session cookie and goes to the login. */
export async function logoutAction(): Promise<void> {
  await clearSession();
  redirect('/login');
}
