import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

const SETUP_NOTICES: Record<string, string> = {
  ok: 'First admin created. Sign in with the email and password you just chose.',
  closed: 'Setup was already completed. Sign in instead.',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  if (await getSessionToken()) redirect('/');
  const { setup } = await searchParams;
  const notice = setup ? SETUP_NOTICES[setup] : undefined;
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-8">
        <p className="font-mono text-xs tracking-widest text-primary uppercase">Offline Time Tracking</p>
        <h1 className="mt-2 mb-6 text-2xl font-semibold">Admin sign in</h1>
        {notice ? (
          <p role="status" className="mb-4 rounded-lg border border-border px-3 py-2 text-sm">
            {notice}
          </p>
        ) : null}
        <LoginForm />
      </div>
    </main>
  );
}
