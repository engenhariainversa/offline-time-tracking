import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthFrame } from '@/components/auth-frame';
import { getSessionToken } from '@/lib/session';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

const SETUP_NOTICES: Record<string, string> = {
  ok: 'First admin created. Sign in with the email and password you just chose.',
  closed: 'Setup was already completed. Sign in instead.',
};

/** Outside the shell (deploy-kit spa-app-shell): no sidebar or navbar, so the screen's `<h1>` is its own. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  if (await getSessionToken()) redirect('/');
  const { setup } = await searchParams;
  const notice = setup ? SETUP_NOTICES[setup] : undefined;
  return (
    <AuthFrame title={<h1 className="font-heading text-xl font-semibold">Sign in</h1>}>
      {notice ? (
        <p
          role="status"
          className="mb-4 rounded-md border border-success/40 bg-success-soft px-3 py-2 text-sm text-success"
        >
          {notice}
        </p>
      ) : null}
      <LoginForm />
    </AuthFrame>
  );
}
