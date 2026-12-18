import type { SupportPoint } from '@repo/api-contract';
import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@repo/ui/components/table';
import { EmptyState } from './empty-state';
import { StatusBadge } from './status-badge';

export function SupportPointsTable({ supportPoints }: { supportPoints: SupportPoint[] }) {
  if (supportPoints.length === 0) {
    return (
      <EmptyState icon={MapPin} title="No support points yet">
        Create the first one with “New support point”.
      </EmptyState>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Address</TableHead>
          <TableHead>Time zone</TableHead>
          <TableHead className="text-right">Employees</TableHead>
          <TableHead className="text-right">Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {supportPoints.map((sp) => (
          <TableRow key={sp.id}>
            <TableCell>
              <Link href={`/support-points/${sp.id}`} className="font-medium text-primary-ink hover:underline">
                {sp.name}
              </Link>
            </TableCell>
            <TableCell className="text-muted-foreground">{sp.address ?? '—'}</TableCell>
            <TableCell className="text-muted-foreground">{sp.timeZone}</TableCell>
            <TableCell className="text-right tabular-nums">{sp.employeeCount}</TableCell>
            <TableCell className="text-right">
              <StatusBadge active={sp.active} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
