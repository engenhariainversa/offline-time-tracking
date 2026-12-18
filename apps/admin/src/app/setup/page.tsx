import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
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
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-8">
        <p className="font-mono text-xs tracking-widest text-primary uppercase">Offline Time Tracking</p>
        <h1 className="mt-2 text-2xl font-semibold">First admin</h1>
        <p className="mt-2 mb-6 text-sm text-text-muted">
          Nobody can sign in yet. Create the first admin with the setup token: <code>SETUP_TOKEN</code> from the server
          .env, or the one the API printed in its log at startup. This page closes for good afterwards.
        </p>
        <SetupForm needsCompany={status.needsCompany} />
      </div>
    </main>
  );
}
