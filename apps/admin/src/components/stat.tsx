import type { ReactNode } from 'react';
import { Card, CardContent } from '@repo/ui/components/card';

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Card className="py-4">
      <CardContent className="px-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-1 font-heading text-2xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}
