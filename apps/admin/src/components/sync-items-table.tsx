import type { SyncBatchItem, SyncItemStatus } from '@repo/api-contract';
import { Badge } from '@repo/ui/components/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@repo/ui/components/table';
import { FLAG_LABELS } from '@/lib/flags';
import { formatInZone } from '@/lib/time';
import { formatCode } from './employees-table';

const STATUS: Record<SyncItemStatus, { label: string; variant: 'success' | 'muted' | 'destructive' }> = {
  accepted: { label: 'Accepted', variant: 'success' },
  duplicate: { label: 'Already received', variant: 'muted' },
  rejected: { label: 'Rejected', variant: 'destructive' },
};

export function SyncItemsTable({
  items,
  deviceId,
  timeZone,
  pointName,
}: {
  items: SyncBatchItem[];
  deviceId: string;
  timeZone: string;
  pointName: Map<string, string>;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="text-right">#</TableHead>
          <TableHead>Code</TableHead>
          <TableHead>Employee</TableHead>
          <TableHead>Support point</TableHead>
          <TableHead>Recorded at</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Reason / flags</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((it) => (
          <TableRow key={it.entryId}>
            <TableCell className="text-right tabular-nums text-muted-foreground">{it.position + 1}</TableCell>
            <TableCell className="font-mono tabular-nums">{formatCode(it.employeeCode)}</TableCell>
            <TableCell className="font-medium">
              {it.employeeName ?? 'Unknown employee'}
              {it.recordedDeviceId !== deviceId ? (
                <span className="block text-xs font-normal text-muted-foreground">
                  recorded under a previous registration
                </span>
              ) : null}
            </TableCell>
            <TableCell>{pointName.get(it.supportPointId) ?? '—'}</TableCell>
            <TableCell className="tabular-nums">{formatInZone(it.recordedAt, timeZone)}</TableCell>
            <TableCell>
              <Badge variant={STATUS[it.status].variant}>{STATUS[it.status].label}</Badge>
            </TableCell>
            <TableCell>
              <div className="flex flex-wrap items-center gap-1">
                {it.reason ? <span className="text-sm text-danger">{it.reason}</span> : null}
                {it.flags.map((f) => (
                  <Badge key={f} variant="outline" title={FLAG_LABELS[f].hint}>
                    {FLAG_LABELS[f].label}
                  </Badge>
                ))}
                {!it.reason && it.flags.length === 0 ? <span className="text-muted-foreground">—</span> : null}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
