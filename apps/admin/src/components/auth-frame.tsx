import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader } from '@repo/ui/components/card';
import { APP_NAME } from '@/lib/app';
import { Logo } from './logo';

/**
 * Layout of the screens outside the shell (login, first-admin setup): no sidebar, no navbar, one centered card.
 * The page passes its own heading (`title`, the screen's `<h1>`, written in the page itself) and the form.
 */
export function AuthFrame({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-2 font-heading font-semibold">
        <Logo className="size-6" />
        <span>{APP_NAME}</span>
      </div>
      <Card className="w-full max-w-sm">
        <CardHeader>{title}</CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </main>
  );
}
