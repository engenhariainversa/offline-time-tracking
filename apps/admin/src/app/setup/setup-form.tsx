'use client';

import { ADMIN_PASSWORD_MIN_LENGTH } from '@repo/api-contract';
import { useActionState, useEffect } from 'react';
import { completeSetup, type SetupFormState } from './actions';

/** API codes → text. A code without an entry shows the API's own message. */
const MESSAGES: Record<string, string> = {
  SETUP_TOKEN_INVALID:
    'Invalid setup token. Use SETUP_TOKEN from the server .env, or the one the API printed in its log.',
  SETUP_EMAIL_NOT_ALLOWED: 'This email is not allowed to become the first admin (STAFF_BOOTSTRAP_EMAILS).',
  PASSWORD_MISMATCH: 'The passwords do not match.',
  RATE_LIMITED: 'Too many attempts. Wait a minute and try again.',
  API_UNREACHABLE: 'The API did not answer. Try again in a moment.',
  UNKNOWN: 'Something went wrong. Try again.',
};

const input = 'rounded-lg border border-border bg-bg px-3 py-2 outline-none focus:border-primary';

function Field(props: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="text-text-muted">{props.label}</span>
      {props.children}
      {props.hint ? <span className="text-xs text-text-muted">{props.hint}</span> : null}
    </label>
  );
}

export function SetupForm({ needsCompany }: { needsCompany: boolean }) {
  const [state, action, pending] = useActionState<SetupFormState, FormData>(completeSetup, {});
  const error = state.error ? (MESSAGES[state.error] ?? state.message ?? MESSAGES.UNKNOWN) : null;

  useEffect(() => {
    if (state.redirectTo) window.location.replace(state.redirectTo);
  }, [state.redirectTo]);

  if (state.redirectTo) {
    return (
      <p role="status" className="text-sm">
        Done.{' '}
        <a href={state.redirectTo} className="text-primary underline">
          Continue to sign in
        </a>
        .
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Setup token">
        <input name="token" type="password" autoComplete="off" required className={input} />
      </Field>
      {needsCompany ? (
        <Field label="Company name">
          <input name="companyName" required defaultValue={state.values?.companyName} className={input} />
        </Field>
      ) : null}
      <Field label="Your name">
        <input name="name" autoComplete="name" required defaultValue={state.values?.name} className={input} />
      </Field>
      <Field label="Your email">
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue={state.values?.email}
          className={input}
        />
      </Field>
      <Field label="Password" hint={`At least ${ADMIN_PASSWORD_MIN_LENGTH} characters; a passphrase works well.`}>
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={ADMIN_PASSWORD_MIN_LENGTH}
          required
          className={input}
        />
      </Field>
      <Field label="Repeat the password">
        <input
          name="passwordConfirm"
          type="password"
          autoComplete="new-password"
          minLength={ADMIN_PASSWORD_MIN_LENGTH}
          required
          className={input}
        />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="mt-2 rounded-lg bg-primary px-4 py-2 font-medium text-bg transition hover:opacity-90 disabled:opacity-60"
      >
        {pending ? 'Creating…' : 'Create the first admin'}
      </button>
    </form>
  );
}
