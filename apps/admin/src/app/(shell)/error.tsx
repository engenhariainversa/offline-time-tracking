'use client';

import { RotateCw, TriangleAlert } from 'lucide-react';
import { Button } from '@repo/ui/components/button';
import { PageBar } from '@repo/ui/shell';

/**
 * Error state of every page inside the shell: the sidebar and navbar stay, the navbar says what happened and the
 * retry is its action. Server messages are hidden in production (Next sends only the digest), so the text is
 * generic and the digest is shown to quote in a report.
 */
export default function ShellError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <PageBar title="Something went wrong" description="This page could not load.">
        <Button onClick={reset}>
          <RotateCw aria-hidden="true" /> Try again
        </Button>
      </PageBar>
      <div role="alert" className="flex flex-col items-center gap-2 px-4 py-10 text-center">
        <TriangleAlert aria-hidden="true" className="size-6 text-danger" />
        <p className="font-medium">The data for this page did not arrive.</p>
        <p className="max-w-md text-sm text-muted-foreground">
          The API may be restarting. Try again in a moment.
          {error.digest ? ` Reference: ${error.digest}.` : null}
        </p>
      </div>
    </>
  );
}
