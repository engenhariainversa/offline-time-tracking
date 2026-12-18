'use client';

import { Button } from '@repo/ui/components/button';
import { AuthFrame } from '@/components/auth-frame';

/**
 * Last-resort error state, outside the shell: catches what the shell layout itself throws (the API down while
 * loading the signed-in admin). Errors of a page inside the shell are handled by app/(shell)/error.tsx.
 */
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AuthFrame title={<h1 className="font-heading text-xl font-semibold">The panel could not load</h1>}>
      <p role="alert" className="mb-4 text-sm text-muted-foreground">
        The API may be restarting. Try again in a moment.
        {error.digest ? ` Reference: ${error.digest}.` : null}
      </p>
      <Button onClick={reset} className="w-full">
        Try again
      </Button>
    </AuthFrame>
  );
}
