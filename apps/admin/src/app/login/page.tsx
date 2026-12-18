import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage() {
  if (await getSessionToken()) redirect('/');
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-8">
        <p className="font-mono text-xs tracking-widest text-primary uppercase">Offline Time Tracking</p>
        <h1 className="mt-2 mb-6 text-2xl font-semibold">Admin sign in</h1>
        <LoginForm />
      </div>
    </main>
  );
}
