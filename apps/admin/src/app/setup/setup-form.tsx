'use client';

import { ADMIN_PASSWORD_MIN_LENGTH } from '@repo/api-contract';
import { useActionState, useEffect, useId, type ReactNode } from 'react';
import { Button } from '@repo/ui/components/button';
import { Input } from '@repo/ui/components/input';
import { Label } from '@repo/ui/components/label';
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

/** Label + input (+ hint). `children` receives the id that ties the label and the hint to the input. */
function Field(props: { label: string; hint?: string; children: (id: string, hintId?: string) => ReactNode }) {
  const id = useId();
  const hintId = props.hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{props.label}</Label>
      {props.children(id, hintId)}
      {props.hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {props.hint}
        </p>
      ) : null}
    </div>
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
        <a href={state.redirectTo} className="text-primary-ink underline">
          Continue to sign in
        </a>
        .
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Setup token">
        {(id) => <Input id={id} name="token" type="password" autoComplete="off" required />}
      </Field>
      {needsCompany ? (
        <Field label="Company name">
          {(id) => <Input id={id} name="companyName" required defaultValue={state.values?.companyName} />}
        </Field>
      ) : null}
      <Field label="Your name">
        {(id) => <Input id={id} name="name" autoComplete="name" required defaultValue={state.values?.name} />}
      </Field>
      <Field label="Your email">
        {(id) => (
          <Input
            id={id}
            name="email"
            type="email"
            autoComplete="username"
            required
            defaultValue={state.values?.email}
          />
        )}
      </Field>
      <Field label="Password" hint={`At least ${ADMIN_PASSWORD_MIN_LENGTH} characters; a passphrase works well.`}>
        {(id, hintId) => (
          <Input
            id={id}
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={ADMIN_PASSWORD_MIN_LENGTH}
            required
            aria-describedby={hintId}
          />
        )}
      </Field>
      <Field label="Repeat the password">
        {(id) => (
          <Input
            id={id}
            name="passwordConfirm"
            type="password"
            autoComplete="new-password"
            minLength={ADMIN_PASSWORD_MIN_LENGTH}
            required
          />
        )}
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="mt-2">
        {pending ? 'Creating…' : 'Create the first admin'}
      </Button>
    </form>
  );
}
