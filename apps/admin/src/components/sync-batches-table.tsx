import type { SyncBatch } from '@repo/api-contract';
import { RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@repo/ui/components/table';
import { formatInZone, formatSkew } from '@/lib/time';
import { EmptyState } from './empty-state';

export function SyncBatchesTable({ batches, timeZone }: { batches: SyncBatch[]; timeZone: string }) {
  if (batches.length === 0) {
    return (
      <EmptyState icon={RefreshCw} title="No syncs yet">
        Punches recorded on this phone show up here after its first sync.
      </EmptyState>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Received</TableHead>
          <TableHead>Phone sent</TableHead>
          <TableHead>Clock</TableHead>
          <TableHead className="text-right">Entries</TableHead>
          <TableHead className="text-right">Accepted</TableHead>
          <TableHead className="text-right">Duplicate</TableHead>
          <TableHead className="text-right">Rejected</TableHead>
          <TableHead className="text-right">Waiting on phone</TableHead>
          <TableHead>App</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {batches.map((b) => (
          <TableRow key={b.id}>
            <TableCell>
              <Link
                href={`/devices/${b.deviceId}/syncs/${b.id}`}
                className="font-medium text-primary-ink hover:underline"
              >
                {formatInZone(b.receivedAt, timeZone)}
              </Link>
            </TableCell>
            <TableCell className="text-muted-foreground">{formatInZone(b.deviceSentAt, timeZone)}</TableCell>
            <TableCell className="text-muted-foreground">{formatSkew(b.clockSkewMs)}</TableCell>
            <TableCell className="text-right tabular-nums">{b.entryCount}</TableCell>
            <TableCell className="text-right tabular-nums">{b.acceptedCount}</TableCell>
            <TableCell className="text-right tabular-nums">{b.duplicateCount}</TableCell>
            <TableCell className={`text-right tabular-nums ${b.rejectedCount > 0 ? 'text-danger' : ''}`}>
              {b.rejectedCount}
            </TableCell>
            <TableCell className="text-right tabular-nums">{b.queueSize}</TableCell>
            <TableCell className="text-muted-foreground">{b.appVersion ?? '—'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
