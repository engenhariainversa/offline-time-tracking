import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthFrame } from '@/components/auth-frame';
import { api } from '@/lib/api';
import { LOGIN_PATH } from '@/lib/setup-gate';
import { SetupForm } from './setup-form';

export const metadata: Metadata = { title: 'First admin' };
export const dynamic = 'force-dynamic';

/**
 * First admin: outside the panel shell, like the login. Exists only while no admin exists; the proxy
 * already sends /setup to the login afterwards, and the page checks again on the server.
 */
export default async function SetupPage() {
  const status = await api.setupStatus();
  if (!status.required) redirect(LOGIN_PATH);
  return (
    <AuthFrame
      title={
        <>
          <h1 className="font-heading text-xl font-semibold">First admin</h1>
          <p className="text-sm text-muted-foreground">
            Nobody can sign in yet. Create the first admin with the setup token: <code>SETUP_TOKEN</code> from the
            server .env, or the one the API printed in its log at startup. This page closes for good afterwards.
          </p>
        </>
      }
    >
      <SetupForm needsCompany={status.needsCompany} />
    </AuthFrame>
  );
}
