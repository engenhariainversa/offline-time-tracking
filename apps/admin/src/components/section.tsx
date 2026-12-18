import type { ReactNode } from 'react';
import { Card, CardAction, CardContent, CardHeader } from '@repo/ui/components/card';

/** A titled block of the page content. Sections use `<h2>`: the page `<h1>` lives in the navbar. */
export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b px-5 py-3 [.border-b]:pb-3">
        <h2 className="leading-none font-semibold">{title}</h2>
        {action ? <CardAction>{action}</CardAction> : null}
      </CardHeader>
      <CardContent className="px-5 py-2">{children}</CardContent>
    </Card>
  );
}
